"""Config- und Options-Flow für Zeitarchiv.

Verbindung (Host/Port/Token) hier im Config-Flow; grobe Filter (Labels/
Entities/Bereiche/Geräte, Exclude) im
Options-Flow — Einstellungen je Entität leben in der App-eigenen
Oberfläche, nicht hier (Konzept Abschnitt 03).
"""

from __future__ import annotations

import logging
from typing import Any

import voluptuous as vol
from homeassistant import config_entries
from homeassistant.const import CONF_HOST, CONF_NAME, CONF_PORT
from homeassistant.core import callback
from homeassistant.data_entry_flow import FlowResult, section
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers import selector
from homeassistant.loader import async_get_integration

from .api import ZeitarchivApiError, ZeitarchivAuthError, ZeitarchivClient
from .const import (
    CONF_API_TOKEN,
    CONF_AREAS,
    CONF_CARD_SHARED_CHARTS,
    CONF_CARD_SHARED_TABLES,
    CONF_DECIMAL_PLACES,
    CONF_DEVICES,
    CONF_ENTITIES,
    CONF_ENTITY_PATTERNS,
    CONF_EXCLUDE_ENTITIES,
    CONF_EXCLUDE_ENTITY_PATTERNS,
    CONF_LABELS,
    DEFAULT_DECIMAL_PLACES,
    DEFAULT_PORT,
    DOMAIN,
)
from .filtering import normalize_entity_patterns
from .options_transfer import OptionsImportError, export_options, import_options
from .selection_apply import merge_options
from .selection_ledger import FILTER_KEYS

_LOGGER = logging.getLogger(__name__)

CONF_YAML_CONFIG = "yaml_config"
CONF_ADDITIONAL_SELECTION = "additional_selection"
CONF_EXCLUSIONS = "exclusions"
CONF_VALUE_PROCESSING = "value_processing"
REPORT_ENTITY_LIMIT = 200


def _pattern_text(value: Any) -> str:
    """Wandelt gespeicherte Muster in den mehrzeiligen Formularwert um."""
    if isinstance(value, str):
        return value
    return "\n".join(value or [])


def _flatten_filter_input(user_input: dict[str, Any]) -> dict[str, Any]:
    """Überführt native HA-Sections in die flache Options-Struktur."""
    flattened = dict(user_input)
    for section_key in (
        CONF_ADDITIONAL_SELECTION,
        CONF_EXCLUSIONS,
        CONF_VALUE_PROCESSING,
    ):
        section_values = flattened.pop(section_key, {})
        if isinstance(section_values, dict):
            flattened.update(section_values)
    return flattened


def _entity_lines(entity_ids: list[str], remaining: int) -> tuple[list[str], int]:
    """Formatiert einen begrenzten Teil der Entity-Liste für die Vorschau."""
    visible = entity_ids[:remaining]
    lines = [f"- `{entity_id}`" for entity_id in visible]
    hidden = len(entity_ids) - len(visible)
    if hidden:
        lines.append(f"- … (+{hidden})")
    return lines, remaining - len(visible)


def _named_items(listed: Any) -> dict[int, str]:
    """ID → Name aus der Antwort der App. Einträge ohne ganzzahlige ID oder Namen werden übergangen, statt den
    Schritt mit einem KeyError abzubrechen."""
    items: dict[int, str] = {}
    for item in listed if isinstance(listed, list) else []:
        if not isinstance(item, dict) or "name" not in item:
            continue
        try:
            items[int(item["id"])] = str(item["name"])
        except (KeyError, TypeError, ValueError):
            continue
    return items


def _known_ids(chosen: Any, known: dict[int, str]) -> list[int]:
    """Nur IDs, die die App kennt. Ungültige Formularwerte fallen weg (statt mit ValueError zu enden)."""
    result: set[int] = set()
    for value in chosen if isinstance(chosen, (list, tuple, set)) else []:
        try:
            number = int(value)
        except (TypeError, ValueError):
            continue
        if number in known:
            result.add(number)
    return sorted(result)


def _build_filter_report(hass: Any, options: dict[str, Any]) -> dict[str, str]:
    """Erstellt die Vorschau der aktuell tatsächlich aufgelösten Entitäten."""
    # Laufzeitimport vermeidet einen Modulzyklus beim Laden des Config-Flows.
    from . import _resolve_filters

    filters = _resolve_filters(hass, options)

    registry = er.async_get(hass)
    state_ids = {state.entity_id for state in hass.states.async_all()}
    registry_ids = {entry.entity_id for entry in registry.entities.values()}
    candidates = state_ids | registry_ids

    def included_before_exclusions(entity_id: str) -> bool:
        return filters.matches(entity_id, apply_exclusions=False)

    def included_after_exclusions(entity_id: str) -> bool:
        return filters.matches(entity_id)

    matching = {
        entity_id for entity_id in candidates if included_after_exclusions(entity_id)
    }
    current = sorted(matching & state_ids)
    without_state = sorted(matching - state_ids)
    excluded = sorted(
        entity_id
        for entity_id in candidates
        if included_before_exclusions(entity_id)
        and not included_after_exclusions(entity_id)
    )

    domain_counts: dict[str, int] = {}
    for entity_id in current:
        domain = entity_id.split(".", 1)[0]
        domain_counts[domain] = domain_counts.get(domain, 0) + 1
    summary = (
        ", ".join(
            f"`{domain}`: {count}" for domain, count in sorted(domain_counts.items())
        )
        or "—"
    )

    remaining = REPORT_ENTITY_LIMIT
    current_lines, remaining = _entity_lines(current, remaining)
    without_state_lines, remaining = _entity_lines(without_state, remaining)
    excluded_lines, remaining = _entity_lines(excluded, remaining)
    limited = (
        remaining == 0
        and (len(current) + len(without_state) + len(excluded)) > REPORT_ENTITY_LIMIT
    )
    return {
        "label_count": str(len(filters.selected_labels)),
        "decimal_places": str(options.get(CONF_DECIMAL_PLACES, DEFAULT_DECIMAL_PLACES)),
        "current_count": str(len(current)),
        "domain_summary": summary,
        "current_entities": "\n".join(current_lines) or "- —",
        "without_state_count": str(len(without_state)),
        "without_state_entities": "\n".join(without_state_lines) or "- —",
        "excluded_count": str(len(excluded)),
        "excluded_entities": "\n".join(excluded_lines) or "- —",
        "limit_note": (
            f"⚠ {REPORT_ENTITY_LIMIT} / "
            f"{len(current) + len(without_state) + len(excluded)} Entity-IDs"
            if limited
            else ""
        ),
    }


STEP_USER_DATA_SCHEMA = vol.Schema(
    {
        # Nur von Home Assistant serialisierbare Standardvalidatoren im
        # Formularschema verwenden. Eigene Python-Callables lassen den Flow
        # bereits beim Laden mit HTTP 500 scheitern; die Leerwertprüfung
        # erfolgt deshalb nach dem Absenden in async_step_user().
        vol.Required(CONF_NAME, default="Produktivsystem"): str,
        vol.Required(CONF_HOST, default="localhost"): str,
        vol.Required(CONF_PORT, default=DEFAULT_PORT): vol.Coerce(int),
        vol.Required(CONF_API_TOKEN): selector.TextSelector(
            selector.TextSelectorConfig(type=selector.TextSelectorType.PASSWORD)
        ),
    }
)


async def _validate_input(hass: Any, data: dict[str, Any]) -> None:
    """Testet die Verbindung zur App. Wirft bei Fehlschlag."""
    integration = await async_get_integration(hass, DOMAIN)
    client = ZeitarchivClient(
        data[CONF_HOST],
        data[CONF_PORT],
        data[CONF_API_TOKEN],
        integration_version=str(integration.version) if integration.version else None,
        language=hass.config.language,
    )
    await hass.async_add_executor_job(client.test_connection)


def _same_target(entry: config_entries.ConfigEntry, data: dict[str, Any]) -> bool:
    """Gleicher Host, Port UND Token — dann ginge jeder Wert doppelt an dieselbe App."""
    return all(
        entry.data.get(key) == data[key] for key in (CONF_HOST, CONF_PORT, CONF_API_TOKEN)
    )


async def _reauth_target_is_demo_mode(hass: Any, data: dict[str, Any]) -> bool:
    """DEMO_MODUS_REAUTH_PLAN.md, zweite Sicherheitsebene (die erste sitzt
    in queue_writer.py::_probe_demo_mode() und vermeidet den Reauth meist
    schon von vornherein) — nur für async_step_reauth_confirm, NICHT für
    user/reconfigure: dort ist eine bewusst gewählte Demo-Instanz als Ziel
    plausibel, bei einem automatisch ausgelösten Reauth einer bestehenden
    Verbindung dagegen eher ein Versehen. Best-effort: jeder Fehlschlag
    (Netz, kaputtes JSON, ältere App-Version ohne das Feld) gilt als
    False — dieser Zusatz-Check darf den eigentlichen Reauth nie selbst
    blockieren."""
    integration = await async_get_integration(hass, DOMAIN)
    client = ZeitarchivClient(
        data[CONF_HOST],
        data[CONF_PORT],
        data[CONF_API_TOKEN],
        integration_version=str(integration.version) if integration.version else None,
        language=hass.config.language,
    )
    try:
        notices = await hass.async_add_executor_job(client.get_notices)
    except ZeitarchivApiError:
        return False
    return notices.get("demo_mode") is True


class ZeitarchivConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    """Verbindung zur Zeitarchiv-App einrichten."""

    VERSION = 2

    def _async_update_and_finish(
        self, entry: config_entries.ConfigEntry, **kwargs: Any
    ) -> FlowResult:
        """Speichert die Änderung und sorgt für genau einen Reload.

        Läuft der Entry, plant der in __init__.py registrierte Update-Listener
        den Reload — async_update_reload_and_abort() würde ihn dann ab HA
        2026.12 ein zweites Mal anstoßen und fehlschlagen. Ist das Setup
        dagegen gescheitert (z. B. ConfigEntryAuthFailed beim Start), hat HA
        den Listener beim Aufräumen schon entfernt; dann muss der Flow selbst
        neu laden, sonst bliebe der Entry trotz neuem Token im Fehlerzustand.
        """
        if entry.update_listeners:
            return self.async_update_and_abort(entry, **kwargs)
        return self.async_update_reload_and_abort(entry, **kwargs)

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            name = user_input[CONF_NAME].strip()
            if not name:
                errors[CONF_NAME] = "invalid_name"
            else:
                user_input = {**user_input, CONF_NAME: name}
                # Ein Home Assistant darf mehrere Zeitarchiv-Ziele parallel
                # bedienen (z. B. Produktiv- und Testsystem). Deshalb ist der
                # Endpunkt ausdrücklich keine Config-Entry-Unique-ID: Auch
                # derselbe Host/Port kann mit einem zweiten benannten Eintrag
                # eingerichtet werden (etwa mit einem zweiten Token einer
                # Demo-Instanz). Laufzeitdaten und Diagnose-Entities sind
                # ohnehin über entry.entry_id voneinander getrennt. Nur ein
                # Eintrag mit demselben Token schickte jeden Wert doppelt an
                # dieselbe App — das ist nie gewollt.
                self._async_abort_entries_match(
                    {
                        CONF_HOST: user_input[CONF_HOST],
                        CONF_PORT: user_input[CONF_PORT],
                        CONF_API_TOKEN: user_input[CONF_API_TOKEN],
                    }
                )
                try:
                    await _validate_input(self.hass, user_input)
                except ZeitarchivAuthError:
                    errors["base"] = "invalid_auth"
                except ZeitarchivApiError:
                    errors["base"] = "cannot_connect"
                except Exception:  # noqa: BLE001
                    _LOGGER.exception("Unerwarteter Fehler beim Verbindungstest")
                    errors["base"] = "unknown"
                else:
                    return self.async_create_entry(
                        title=f"Zeitarchiv ({name})", data=user_input
                    )

        return self.async_show_form(
            step_id="user", data_schema=STEP_USER_DATA_SCHEMA, errors=errors
        )

    async def async_step_reconfigure(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        """Host/Port/Token nachträglich ändern (Einstellungen → Geräte & Dienste →
        Zeitarchiv → Neu konfigurieren) — Gegenstück zur Möglichkeit, den Token
        in der Zeitarchiv-GUI selbst neu zu generieren/zu löschen (Bereich
        "Verbindung"): ohne diesen Schritt gäbe es keine Stelle, den hier
        hinterlegten Token an einen dort geänderten anzupassen."""
        errors: dict[str, str] = {}
        entry = self.hass.config_entries.async_get_entry(self.context["entry_id"])
        if user_input is not None:
            name = user_input[CONF_NAME].strip()
            if not name:
                errors[CONF_NAME] = "invalid_name"
            else:
                user_input = {**user_input, CONF_NAME: name}
                if any(
                    _same_target(other, user_input)
                    for other in self._async_current_entries(include_ignore=False)
                    if other.entry_id != entry.entry_id
                ):
                    errors["base"] = "already_configured"
                else:
                    try:
                        await _validate_input(self.hass, user_input)
                    except ZeitarchivAuthError:
                        errors["base"] = "invalid_auth"
                    except ZeitarchivApiError:
                        errors["base"] = "cannot_connect"
                    except Exception:  # noqa: BLE001
                        _LOGGER.exception("Unerwarteter Fehler beim Verbindungstest")
                        errors["base"] = "unknown"
                if not errors:
                    return self._async_update_and_finish(
                        entry,
                        data=user_input,
                        title=f"Zeitarchiv ({name})",
                    )

        return self.async_show_form(
            step_id="reconfigure",
            data_schema=vol.Schema(
                {
                    vol.Required(
                        CONF_NAME,
                        default=entry.data.get(CONF_NAME, "Produktivsystem"),
                    ): str,
                    vol.Required(CONF_HOST, default=entry.data[CONF_HOST]): str,
                    vol.Required(CONF_PORT, default=entry.data[CONF_PORT]): vol.Coerce(
                        int
                    ),
                    vol.Required(
                        CONF_API_TOKEN, default=entry.data[CONF_API_TOKEN]
                    ): selector.TextSelector(
                        selector.TextSelectorConfig(
                            type=selector.TextSelectorType.PASSWORD
                        )
                    ),
                }
            ),
            errors=errors,
        )

    async def async_step_reauth(self, entry_data: dict[str, Any]) -> FlowResult:
        """Von HA automatisch gestartet, sobald der Queue-Writer einen
        abgelehnten Token meldet (siehe on_auth_failed in __init__.py) — der
        naheliegendste Moment für "Token neu setzen": genau dann, wenn er
        gerade abgelehnt wurde, statt dass man das erst im Log bemerken müsste."""
        self._reauth_entry_data = entry_data
        self._pending_reauth_data: dict[str, Any] | None = None
        return await self.async_step_reauth_confirm()

    async def async_step_reauth_confirm(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            data = {
                **self._reauth_entry_data,
                CONF_API_TOKEN: user_input[CONF_API_TOKEN],
            }
            try:
                await _validate_input(self.hass, data)
            except ZeitarchivAuthError:
                errors["base"] = "invalid_auth"
            except ZeitarchivApiError:
                errors["base"] = "cannot_connect"
            except Exception:  # noqa: BLE001
                _LOGGER.exception("Unerwarteter Fehler beim Verbindungstest")
                errors["base"] = "unknown"
            else:
                # DEMO_MODUS_REAUTH_PLAN.md: der neue Token gehört zu einer
                # Instanz, die gerade im Demo-Modus läuft — vermutlich, weil
                # die App umgeschaltet wurde, während diese Verbindung noch
                # den alten (Produktiv-)Token hatte. Erst bestätigen lassen,
                # statt stillschweigend umzustellen.
                if await _reauth_target_is_demo_mode(self.hass, data):
                    self._pending_reauth_data = data
                    return await self.async_step_reauth_confirm_demo_warning()
                return self._async_update_and_finish(self._get_reauth_entry(), data=data)

        return self.async_show_form(
            step_id="reauth_confirm",
            data_schema=vol.Schema(
                {
                    vol.Required(CONF_API_TOKEN): selector.TextSelector(
                        selector.TextSelectorConfig(
                            type=selector.TextSelectorType.PASSWORD
                        )
                    ),
                }
            ),
            errors=errors,
        )

    async def async_step_reauth_confirm_demo_warning(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        """Zwischenschritt, nur erreicht wenn _reauth_target_is_demo_mode()
        oben zugeschlagen hat. Bestätigt der Nutzer NICHT, bricht der Flow
        einfach ab — der ursprüngliche (Produktiv-)Token bleibt unangetastet
        in der Config-Entry stehen und funktioniert von selbst wieder, sobald
        die App zurück auf Produktiv geschaltet wird (DEMO_MODUS_REAUTH_PLAN.md)."""
        if user_input is not None:
            data = self._pending_reauth_data
            self._pending_reauth_data = None
            if user_input.get("confirm"):
                return self._async_update_and_finish(self._get_reauth_entry(), data=data)
            return self.async_abort(reason="demo_mode_reauth_cancelled")

        return self.async_show_form(
            step_id="reauth_confirm_demo_warning",
            data_schema=vol.Schema({vol.Required("confirm", default=False): bool}),
            description_placeholders={"connection": self._get_reauth_entry().title},
        )

    @staticmethod
    @callback
    def async_get_options_flow(
        config_entry: config_entries.ConfigEntry,
    ) -> config_entries.OptionsFlow:
        return ZeitarchivOptionsFlow()


class ZeitarchivOptionsFlow(config_entries.OptionsFlow):
    """Grobe Filter — Standard-Auflösung/-Aufbewahrung für neu erkannte
    Entitäten werden NICHT hier gepflegt, sondern ausschließlich in der
    App-Oberfläche (Einstellungen → Archivierung): Index.get_or_create_entity()
    liest sie direkt aus der App-eigenen settings-Tabelle, nie aus
    config_entry.options. Ein gleichnamiges Feld hier wäre also reine
    Attrappe ohne jede Wirkung — deshalb bewusst nicht dupliziert."""

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        """Zeigt ein übersichtliches Menü statt sofort aller Filterfelder."""
        return self.async_show_menu(
            step_id="init",
            menu_options=["filters", "overview", "card_sharing", "export", "import"],
        )

    async def async_step_overview(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        """Zeigt die mit den gespeicherten Filtern erfassten Entitäten."""
        if user_input is not None:
            return await self.async_step_init()
        return self.async_show_form(
            step_id="overview",
            data_schema=vol.Schema({}),
            description_placeholders=_build_filter_report(
                self.hass, dict(self.config_entry.options)
            ),
        )

    def _card_options(self) -> dict[str, Any]:
        """Die Freigabe der Karte: gehört nicht zu den Archivfiltern und bleibt deshalb
        beim Speichern der Filter und beim YAML-Import erhalten."""
        return {
            key: self.config_entry.options[key]
            for key in (CONF_CARD_SHARED_CHARTS, CONF_CARD_SHARED_TABLES)
            if key in self.config_entry.options
        }

    def _merge_concurrent_changes(self, pending: dict[str, Any]) -> dict[str, Any]:
        """Übernimmt, was der Auswahl-Assistent geändert hat, während das Formular offen war.

        Home Assistant bricht einen offenen Options-Flow beim Neuladen nicht ab; das Speichern ersetzte sonst die
        gerade in der App getroffene Auswahl durch den alten Stand. Ohne eine solche Änderung gilt das Formular
        unverändert (auch die Reihenfolge der Entitäten)."""
        current = self.config_entry.options
        base = getattr(self, "_filters_base", None)
        if base is None or all(list(current.get(key) or ()) == base[key] for key in FILTER_KEYS):
            return pending
        merged = merge_options(base, pending, current)
        return {**pending, **{key: merged[key] for key in FILTER_KEYS}}

    async def async_step_card_sharing(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        """Wählt Charts und Tabellen, die die Karte auch Nicht-Administratoren zeigt."""
        runtime = getattr(self.config_entry, "runtime_data", None)
        if runtime is None:
            return self.async_abort(reason="card_unavailable")
        try:
            listed = await self.hass.async_add_executor_job(runtime.client.get_card_items)
        except ZeitarchivApiError:
            return self.async_abort(reason="card_unavailable")
        charts = _named_items(listed.get("items"))
        tables = _named_items(listed.get("tables"))
        options = self.config_entry.options
        if user_input is not None:
            # Nur IDs, die die App kennt: gelöschte Charts fallen beim Speichern weg.
            chosen_charts = _known_ids(user_input.get(CONF_CARD_SHARED_CHARTS, []), charts)
            chosen_tables = _known_ids(user_input.get(CONF_CARD_SHARED_TABLES, []), tables)
            return self.async_create_entry(
                title="",
                data={
                    **options,
                    CONF_CARD_SHARED_CHARTS: chosen_charts,
                    CONF_CARD_SHARED_TABLES: chosen_tables,
                },
            )

        def _field(option: str, names: dict[int, str]) -> tuple[Any, Any]:
            current = [str(value) for value in options.get(option, []) if value in names]
            return (
                vol.Optional(option, default=current),
                selector.SelectSelector(
                    selector.SelectSelectorConfig(
                        options=[
                            selector.SelectOptionDict(value=str(item_id), label=name)
                            for item_id, name in names.items()
                        ],
                        multiple=True,
                        mode=selector.SelectSelectorMode.LIST,
                    )
                ),
            )

        key_charts, field_charts = _field(CONF_CARD_SHARED_CHARTS, charts)
        key_tables, field_tables = _field(CONF_CARD_SHARED_TABLES, tables)
        return self.async_show_form(
            step_id="card_sharing",
            data_schema=vol.Schema({key_charts: field_charts, key_tables: field_tables}),
        )

    async def async_step_filters(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        """Bearbeitet die aktiven Archivfilter."""
        errors: dict[str, str] = {}
        if user_input is not None:
            normalized = _flatten_filter_input(user_input)
            # Eine geleerte Label-Auswahl lässt das Frontend ganz weg.
            normalized.setdefault(CONF_LABELS, [])
            try:
                normalized[CONF_ENTITY_PATTERNS] = normalize_entity_patterns(
                    normalized.get(CONF_ENTITY_PATTERNS, "")
                )
            except ValueError as err:
                errors["base"] = str(err)
            try:
                normalized[CONF_EXCLUDE_ENTITY_PATTERNS] = normalize_entity_patterns(
                    normalized.get(CONF_EXCLUDE_ENTITY_PATTERNS, "")
                )
            except ValueError as err:
                errors["base"] = str(err)
            if not errors:
                self._pending_filters = normalized
                return await self.async_step_filter_preview()

        options = self.config_entry.options
        if user_input is None:
            # Stand, von dem das Formular ausgeht (siehe _merge_concurrent_changes).
            self._filters_base = {key: list(options.get(key) or ()) for key in FILTER_KEYS}
        defaults = (
            _flatten_filter_input(user_input) if user_input is not None else options
        )
        # Labels und Muster tragen suggested_value statt default: Geleert fehlen sie in den abgeschickten Daten,
        # ein default setzte dann den alten Wert wieder ein.
        schema = vol.Schema(
            {
                vol.Optional(
                    CONF_LABELS, description={"suggested_value": defaults.get(CONF_LABELS, [])}
                ): selector.LabelSelector(selector.LabelSelectorConfig(multiple=True)),
                vol.Required(CONF_ADDITIONAL_SELECTION): section(
                    vol.Schema(
                        {
                            vol.Optional(
                                CONF_ENTITIES,
                                default=defaults.get(CONF_ENTITIES, []),
                            ): selector.EntitySelector(
                                selector.EntitySelectorConfig(
                                    multiple=True, reorder=True
                                )
                            ),
                            vol.Optional(
                                CONF_AREAS,
                                default=defaults.get(CONF_AREAS, []),
                            ): selector.AreaSelector(
                                selector.AreaSelectorConfig(multiple=True)
                            ),
                            vol.Optional(
                                CONF_DEVICES,
                                default=defaults.get(CONF_DEVICES, []),
                            ): selector.DeviceSelector(
                                selector.DeviceSelectorConfig(multiple=True)
                            ),
                            vol.Optional(
                                CONF_ENTITY_PATTERNS,
                                description={
                                    "suggested_value": _pattern_text(
                                        defaults.get(CONF_ENTITY_PATTERNS, [])
                                    )
                                },
                            ): selector.TextSelector(
                                selector.TextSelectorConfig(multiline=True)
                            ),
                        }
                    ),
                    {"collapsed": True},
                ),
                vol.Required(CONF_EXCLUSIONS): section(
                    vol.Schema(
                        {
                            vol.Optional(
                                CONF_EXCLUDE_ENTITIES,
                                default=defaults.get(CONF_EXCLUDE_ENTITIES, []),
                            ): selector.EntitySelector(
                                selector.EntitySelectorConfig(
                                    multiple=True, reorder=True
                                )
                            ),
                            vol.Optional(
                                CONF_EXCLUDE_ENTITY_PATTERNS,
                                description={
                                    "suggested_value": _pattern_text(
                                        defaults.get(CONF_EXCLUDE_ENTITY_PATTERNS, [])
                                    )
                                },
                            ): selector.TextSelector(
                                selector.TextSelectorConfig(multiline=True)
                            ),
                        }
                    ),
                    {"collapsed": True},
                ),
                vol.Required(CONF_VALUE_PROCESSING): section(
                    vol.Schema(
                        {
                            vol.Optional(
                                CONF_DECIMAL_PLACES,
                                default=defaults.get(
                                    CONF_DECIMAL_PLACES, DEFAULT_DECIMAL_PLACES
                                ),
                            ): vol.All(
                                selector.NumberSelector(
                                    selector.NumberSelectorConfig(
                                        min=0,
                                        max=3,
                                        step=1,
                                        mode=selector.NumberSelectorMode.BOX,
                                    )
                                ),
                                vol.Coerce(int),
                            )
                        }
                    ),
                    {"collapsed": True},
                ),
            }
        )
        return self.async_show_form(
            step_id="filters", data_schema=schema, errors=errors
        )

    async def async_step_filter_preview(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        """Zeigt die effektiv erfassten Entitäten vor dem Speichern."""
        pending = getattr(self, "_pending_filters", None)
        if pending is None:
            return await self.async_step_filters()
        if user_input is not None:
            merged = self._merge_concurrent_changes(pending)
            del self._pending_filters
            return self.async_create_entry(title="", data={**merged, **self._card_options()})
        return self.async_show_form(
            step_id="filter_preview",
            data_schema=vol.Schema({}),
            description_placeholders=_build_filter_report(self.hass, self._merge_concurrent_changes(pending)),
        )

    async def async_step_export(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        """Zeigt eine kopierbare YAML-Fassung ohne Verbindungsdaten/Token."""
        if user_input is not None:
            return await self.async_step_init()
        return self.async_show_form(
            step_id="export",
            data_schema=vol.Schema(
                {
                    vol.Required(
                        CONF_YAML_CONFIG,
                        default=export_options(self.config_entry.options),
                    ): selector.TextSelector(
                        selector.TextSelectorConfig(multiline=True)
                    )
                }
            ),
        )

    async def async_step_import(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        """Importiert einen YAML-Export und ersetzt damit die aktiven Filter."""
        errors: dict[str, str] = {}
        yaml_config = ""
        if user_input is not None:
            yaml_config = user_input[CONF_YAML_CONFIG]
            try:
                imported_options = import_options(yaml_config)
            except OptionsImportError as err:
                errors["base"] = str(err)
            else:
                from . import _migrate_legacy_domain_options

                imported_options = _migrate_legacy_domain_options(
                    self.hass, imported_options
                )
                # Der YAML-Export/-Import betrifft ausschliesslich die
                # Archivfilter (siehe options_transfer.py) — Nachkommastellen
                # bleiben deshalb unangetastet, statt beim Import still auf
                # den Standardwert zurueckzufallen.
                if CONF_DECIMAL_PLACES in self.config_entry.options:
                    imported_options[CONF_DECIMAL_PLACES] = self.config_entry.options[
                        CONF_DECIMAL_PLACES
                    ]
                return self.async_create_entry(
                    title="", data={**imported_options, **self._card_options()}
                )

        return self.async_show_form(
            step_id="import",
            data_schema=vol.Schema(
                {
                    vol.Required(
                        CONF_YAML_CONFIG, default=yaml_config
                    ): selector.TextSelector(
                        selector.TextSelectorConfig(multiline=True)
                    )
                }
            ),
            errors=errors,
        )
