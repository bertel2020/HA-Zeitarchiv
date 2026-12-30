"""Die Zeitarchiv-Integration.

Zwei unabhängige Richtungen:

1. HA → App (Schreibpfad, der eigentliche Zweck): hört auf state_changed,
   filtert nach den Options-Flow-Einstellungen, reicht passende Zustände an
   die Queue/Batch/Retry-Logik weiter, die sie an die App schickt. Erzeugt
   selbst KEINE Entities für die archivierten Daten (die gehören der App,
   nicht HA) — nur eine Handvoll Diagnose-Sensoren (sensor.py,
   entity_category=diagnostic) über den Zustand des Schreibpfads selbst.
   Reines Polling von bereits im Prozess vorhandenem Zustand (kein I/O),
   deshalb dort bewusst kein DataUpdateCoordinator.

2. App → HA (Rückkanal, siehe coordinator.py/binary_sensor.py/repairs.py):
   pollt /api/notices und macht daraus automatisierbare Health-Entities
   sowie Repairs für kritische Fälle. Hier holt ein DataUpdateCoordinator
   tatsächlich externe Daten (das Haus-Muster von fritzbox_phone/oscam) —
   ein Fehlschlag blockiert absichtlich nicht den Schreibpfad, siehe
   coordinator.py.
"""

from __future__ import annotations

import inspect
import logging
import time
from collections.abc import Callable, Iterable, Mapping
from datetime import timedelta
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import (
    CONF_HOST,
    CONF_PORT,
    EVENT_HOMEASSISTANT_STOP,
    EVENT_STATE_CHANGED,
    EVENT_STATE_REPORTED,
)
from homeassistant.core import (
    Event,
    EventStateChangedData,
    HomeAssistant,
    State,
    callback,
)
from homeassistant.exceptions import ConfigEntryAuthFailed
from homeassistant.helpers import area_registry as ar
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.helpers.importlib import async_import_module
from homeassistant.helpers.start import async_at_started
from homeassistant.helpers.storage import Store
from homeassistant.helpers.translation import async_get_cached_translations
from homeassistant.helpers.typing import ConfigType
from homeassistant.loader import async_get_integration

from .api import ZeitarchivApiError, ZeitarchivAuthError, ZeitarchivClient, capabilities_from
from .const import (
    CONF_API_TOKEN,
    CONF_CARD_SHARED_CHARTS,
    CONF_CARD_SHARED_TABLES,
    CONF_DECIMAL_PLACES,
    DEFAULT_DECIMAL_PLACES,
    DOMAIN,
    SIGNAL_TEXT_STATES,
)
from .catalog_sync import CatalogSender
from .coordinator import ZeitarchivNoticesCoordinator
from .data import ZeitarchivConfigEntry, ZeitarchivRuntimeData
from .events import build_event, is_outage, is_text_state, text_allowed
from .filtering import is_state_already_sent, is_state_value_change
from .pending_buffer import CHECK_SECONDS, PendingBuffer
from .queue_writer import ZeitarchivQueueWriter
from .registry_filter import ArchiveFilterMatcher, migrate_legacy_domains
from . import repairs as repairs_mod

_LOGGER = logging.getLogger(__name__)

PLATFORMS: list = ["sensor", "binary_sensor"]

# Persistierter "zuletzt gesendet"-Wasserstand je Entität (entity_id → ts) —
# verhindert, dass der Initial-Snapshot beim Neuladen (Options-Flow-Änderung,
# nicht nur ein HA-Neustart) Werte erneut sendet, die serverseitig längst
# bekannt sind. Ohne den Wasserstand verlässt sich der Snapshot vollständig
# auf die serverseitige Dedup-Prüfung (siehe Kommentar bei initial_events
# unten) — bei genügend Entitäten wird daraus ein Batch aus fast nur
# Duplikaten, der auf der App-Seite pro Duplikat eine Archiv-Datei liest und
# dabei den dortigen Index-Lock so dicht besetzt hält, dass parallele
# Anfragen mit 503 scheitern (an einer echten Installation beobachtet).
_WATERMARK_STORAGE_VERSION = 1
#: Sekunden, die ein geänderter Wasserstand wartet, bevor er in .storage geschrieben wird. Nach jedem Batch
#: (alle paar Sekunden) die ganze Datei neu zu schreiben wären gut 17 000 Schreibvorgänge am Tag, auf einer
#: SD-Karte spürbar. HA schreibt ausstehende Änderungen beim Herunterfahren selbst; beim Entladen schreibt der
#: Eintrag sie sofort.
_WATERMARK_SAVE_DELAY = 30
#: Mindestabstand zwischen zwei weitergereichten state_reported-Meldungen derselben Entität (Sekunden). Das kürzeste
#: Lebenszeichen der App ist eine Stunde, 30 Minuten genügen also.
REPORTED_MIN_INTERVAL = 1800
# Was noch nicht an die App gesendet war (Queue und offener Batch), beim Beenden und bei längeren Aussetzern der App
# gesichert (pending_buffer.py) — wird beim nächsten Start nachgesendet. Die App dedupliziert über die event_id, ein doppelt gesendetes Event schadet nicht.
_PENDING_STORAGE_VERSION = 1
# Bis wann die Integration zuletzt mitgehört hat und ob die App Ausfälle annimmt (Ausfälle von Messwerten). Die
# Fähigkeit steht mit darin, weil die App nach einem Neustart des Rechners oft erst nach Home Assistant antwortet.
_RECORDING_STORAGE_VERSION = 1
#: Hat die Integration länger als so viele Sekunden nicht mitgehört (Home Assistant aus, Eintrag deaktiviert), gilt
#: die Zeit als Ausfall. Ein üblicher Neustart zählt nicht.
_RECORDING_GAP_SECONDS = 300
#: Die Optionen (ohne Freigabe der Karte), mit denen der Eintrag geladen wurde, je Eintrag.
_OPTIONS_SEEN = f"{DOMAIN}_options_seen"


CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Meldet die Lovelace-Karte an (einmal je Home Assistant, nicht je Eintrag).
    Ein Fehler hier lässt nur die Karte weg, nie den Schreibpfad. Deshalb auch der Import erst hier: card.py
    braucht probatio, das ältere Home Assistant nicht mitbringen."""
    try:
        card = await async_import_module(hass, f"{__name__}.card")
        await card.async_setup_card(hass)
    except Exception:  # noqa: BLE001
        _LOGGER.warning("Zeitarchiv-Karte nicht verfügbar", exc_info=True)
    return True


async def async_migrate_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Entfernt den alten Domainfilter bestandserhaltend aus den Optionen."""
    if entry.version > 2:
        return False
    if entry.version < 2:
        migrated = _migrate_legacy_domain_options(hass, dict(entry.options))
        hass.config_entries.async_update_entry(entry, options=migrated, version=2)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ZeitarchivConfigEntry) -> bool:
    """Richtet Zeitarchiv aus einem Config-Entry ein.

    Bricht das Laden mittendrin ab, ruft Home Assistant async_unload_entry nicht auf. Listener und Queue-Worker
    liefen dann weiter, und nach dem nächsten Laden ginge jeder Wert doppelt hinaus. Deshalb räumt der Abbruch
    selbst auf."""
    cleanups: list[Callable[[], Any]] = []
    try:
        return await _async_setup_entry(hass, entry, cleanups)
    except BaseException:
        for cleanup in reversed(cleanups):
            try:
                result = cleanup()
                if inspect.isawaitable(result):
                    await result
            except Exception:  # noqa: BLE001 — der eigentliche Fehler soll sichtbar bleiben
                _LOGGER.warning("Zeitarchiv konnte nach abgebrochenem Laden nicht aufräumen", exc_info=True)
        raise


async def _async_setup_entry(
    hass: HomeAssistant, entry: ZeitarchivConfigEntry, cleanups: list[Callable[[], Any]]
) -> bool:
    """Das eigentliche Laden. ``cleanups``: was ein Abbruch rückgängig machen muss."""
    integration = await async_get_integration(hass, DOMAIN)
    client = ZeitarchivClient(
        entry.data[CONF_HOST],
        entry.data[CONF_PORT],
        entry.data[CONF_API_TOKEN],
        integration_version=str(integration.version) if integration.version else None,
        language=hass.config.language,
        entry_id=entry.entry_id,
    )
    # Verbindungstest vor allem anderen, damit ein Abbruch weder Thread noch
    # Listener zurücklässt. Nur ein abgelehnter Token bricht ab: mit ihm kann
    # ohnehin nichts geschrieben werden, und ConfigEntryAuthFailed startet
    # direkt den Reauth. Eine nicht erreichbare App dagegen bewusst KEIN
    # ConfigEntryNotReady — der Queue-Writer puffert und wiederholt, bis sie
    # wieder da ist; mit ConfigEntryNotReady gingen alle Zustandsänderungen
    # bis zum nächsten Setup-Versuch verloren. Im Demo-Modus ebenfalls kein
    # Abbruch: dort pausiert der Queue-Writer ruhig (siehe repairs.py,
    # demo_mode_paused), statt einen Tokenwechsel zu verlangen.
    # Fähigkeiten der App (siehe api.capabilities_from): "state" heißt, sie
    # nimmt Text-Zustände an. Beim Start aus /api/health, danach jede Minute
    # aus /api/notices nachgeführt (_sync_capabilities unten) — so greift
    # ein App-Update ohne Neustart von Home Assistant. Bis zur ersten
    # Antwort gilt, was die App beim letzten Mal konnte (_recording_store).
    recording_store = _recording_store(hass, entry)
    last_recording: dict[str, Any] = await recording_store.async_load() or {}
    # Ohne den Schlüssel stammt der Store von einer älteren Integration; jede App mit "outages" kann auch "state".
    app_capabilities: dict[str, bool] = {
        "state": bool(last_recording.get("state", last_recording.get("outages"))), "outages": False,
    }
    # Ob die App in diesem Lauf schon gesagt hat, was sie kann. Vorher wäre der Hinweis "kann Text-Zustände noch
    # nicht annehmen" geraten: Sie ist vielleicht nur nicht erreichbar.
    capabilities_known = False
    caps: frozenset[str] = frozenset()
    try:
        caps = await hass.async_add_executor_job(client.test_connection)
        capabilities_known = True
        app_capabilities["state"] = "state" in caps
        app_capabilities["outages"] = "outages" in caps
    except ZeitarchivAuthError as err:
        if err.demo_mode is not True:
            raise ConfigEntryAuthFailed(str(err)) from err
    except ZeitarchivApiError as err:
        app_capabilities["outages"] = bool(last_recording.get("outages"))
        _LOGGER.info(
            "Zeitarchiv-Ziel %s beim Start nicht erreichbar, Events werden gepuffert: %s",
            entry.title,
            err,
        )
    # Wasserstand VOR dem Queue-Writer laden: on_batch_sent unten schreibt
    # bereits ab dem ersten erfolgreichen Batch in dasselbe Dict.
    watermark_store = _watermark_store(hass, entry)
    watermark: dict[str, float] = await watermark_store.async_load() or {}
    watermark_dirty = False
    recorded_until = float(last_recording.get("until") or 0.0)
    if (last_sent := max(watermark.values(), default=0.0)) > recorded_until:
        # Absturz: Der Zeitpunkt des Beendens fehlt, es bleibt der jüngste gesendete Wert. Der Wasserstand hinkt dem
        # Gesendeten um seine Schreibverzögerung hinterher, und einen Ausfall vor einem schon empfangenen Wert
        # verwirft die App als Wiederholung.
        recorded_until = last_sent + 2 * _WATERMARK_SAVE_DELAY
    # Nicht mehr erfasste Entitäten, deren Ausfall gemeldet ist: Die Meldung rückt ihren Wasserstand nicht vor, damit
    # der aktuelle Wert wieder hinausgeht, sobald sie erneut ausgewählt werden.
    dropped: set[str] = set()
    # Zeitstempel des zuletzt nachgesendeten Zustands je Entität (siehe _resend_state).
    resent_ts: dict[str, float] = {}

    def _save_watermark_later() -> None:
        nonlocal watermark_dirty
        watermark_dirty = True
        watermark_store.async_delay_save(lambda: dict(watermark), _WATERMARK_SAVE_DELAY)

    @callback
    def _persist_watermark(batch: list[dict]) -> None:
        changed = False
        for event in batch:
            entity_id = event.get("entity_id")
            ts = event.get("ts")
            if entity_id is None or ts is None or entity_id in dropped:
                continue
            if ts > watermark.get(entity_id, 0.0):
                watermark[entity_id] = ts
                changed = True
        if changed:
            _save_watermark_later()

    async def _flush_watermark() -> None:
        """Beim Entladen sofort schreiben: ein Neuladen liest die Datei, nicht den ausstehenden Zwischenspeicher."""
        nonlocal watermark_dirty
        if watermark_dirty:
            watermark_dirty = False
            await watermark_store.async_save(dict(watermark))

    entry.async_on_unload(_flush_watermark)

    # on_auth_failed läuft im Hintergrund-Thread des Queue-Writers (siehe
    # dessen Docstring, kein homeassistant-Import dort) — hass.add_job statt
    # eines direkten awaits, weil wir hier nicht im Event-Loop sind.
    # async_start_reauth dedupliziert selbst (HA startet keinen zweiten Reauth-
    # Flow, während schon einer offen ist), ein Aufruf pro fehlgeschlagenem
    # Batch ist also unproblematisch. Das ist der Gegenpart zur Möglichkeit,
    # den Token in der Zeitarchiv-GUI selbst neu zu generieren
    # (Einstellungen → Verbindung) — ohne das hier würde ein dort geänderter
    # Token nur endlos leise im Log ausstehende Batches erzeugen.
    # on_demo_mode_detected/on_demo_mode_resolved (DEMO_MODUS_REAUTH_PLAN.md):
    # dieselbe hass.add_job-Notwendigkeit wie on_auth_failed (Hintergrund-
    # Thread, kein Event-Loop) — repairs_mod.async_set_demo_mode_paused_issue
    # ruft ir.async_create_issue/async_delete_issue auf, beide müssen auf dem
    # Event-Loop laufen, nicht auf dem Queue-Writer-Thread. on_batch_sent
    # ebenso: _persist_watermark ist eine Koroutine und muss auf dem
    # Event-Loop laufen, nicht auf dem Queue-Writer-Thread.
    queue_writer = ZeitarchivQueueWriter(
        client,
        on_auth_failed=lambda: hass.add_job(entry.async_start_reauth, hass),
        on_demo_mode_detected=lambda: hass.add_job(
            repairs_mod.async_set_demo_mode_paused_issue, hass, entry, True
        ),
        on_demo_mode_resolved=lambda: hass.add_job(
            repairs_mod.async_set_demo_mode_paused_issue, hass, entry, False
        ),
        on_batch_sent=lambda batch: hass.add_job(_persist_watermark, batch),
    )
    recording_saved = False
    hass_started = False

    async def _save_recorded_until() -> None:
        """Hält fest, bis wann mitgehört wurde. Auch mit jedem gesicherten Puffer: Nach einem Absturz beginnt der
        Ausfall sonst beim letzten gesendeten Wert, obwohl die gesicherten Events danach liegen."""
        if recording_saved or not hass_started:
            return
        await recording_store.async_save({
            "until": time.time(), "outages": app_capabilities["outages"], "state": app_capabilities["state"],
        })

    async def _save_recording_end() -> None:
        """Beim Beenden einmal (zweiter Aufruf: Entladen nach dem Stopp)."""
        nonlocal recording_saved
        await _save_recorded_until()
        recording_saved = recording_saved or hass_started

    pending_buffer = PendingBuffer(
        _pending_store(hass, entry), queue_writer, entry.title, on_saved=_save_recorded_until,
    )

    async def _stop_writer(timeout: float = 15.0) -> bool:
        """Beendet den Worker und sichert, was noch nicht gesendet ist. Mehrfach aufrufbar.

        Gesichert wird auch, wenn der Worker nicht rechtzeitig endet: Eine hängende Anfrage dauert so lange wie
        das Zeitbudget beim Herunterfahren, und mit dem Prozess ginge sonst der ganze Puffer verloren."""
        await _save_recording_end()
        stopped = await hass.async_add_executor_job(queue_writer.stop, timeout)
        pending = await pending_buffer.close()
        if pending:
            _LOGGER.info(
                "Zeitarchiv sichert %d noch nicht gesendete Events für den nächsten Start · Ziel=%s",
                pending,
                entry.title,
            )
        return stopped

    queue_writer.start()
    cleanups.append(_stop_writer)
    # Vor dem Initial-Snapshot und dem Listener, damit sie vor den neueren Zuständen kommen.
    await pending_buffer.restore()

    async def _check_pending(_now) -> None:
        await pending_buffer.check()

    entry.async_on_unload(async_track_time_interval(
        hass, _check_pending, timedelta(seconds=CHECK_SECONDS), cancel_on_shutdown=True,
    ))

    async def _async_ha_stopping(_event: Event) -> None:
        # Beim Herunterfahren entlädt Home Assistant die Einträge nicht: async_unload_entry läuft nie, und der
        # Worker (ein Daemon-Thread) würde mit dem Prozess enden, samt Queue.
        await _stop_writer(10.0)

    entry.async_on_unload(hass.bus.async_listen(EVENT_HOMEASSISTANT_STOP, _async_ha_stopping))
    notices_coordinator = ZeitarchivNoticesCoordinator(hass, entry, client)

    filters = _resolve_filters(hass, entry.options)
    decimal_places = entry.options.get(CONF_DECIMAL_PLACES, DEFAULT_DECIMAL_PLACES)

    # Ausgewählte Entitäten, deren letzter Zustand reiner Text war (siehe
    # events.is_text_state) — Grundlage der Repair-Karte und des Binärsensors
    # "Nicht archivierbare Entitäten". Ohne sie fällt eine solche Entität
    # stillschweigend weg: sie kommt nie in der App an und ist dort deshalb
    # auch nicht auswählbar. Während des Initial-Snapshots wird nur gesammelt
    # und danach einmal aktualisiert, statt je Entität.
    text_state_entities: set[str] = set()
    snapshot_done = False
    # Zuletzt veröffentlichter Stand, nur auf dem Event-Loop geschrieben —
    # der Binärsensor liest ihn beim Anlegen, danach kommt jede Änderung per
    # Dispatcher-Signal.
    text_states_view: dict[str, tuple[str, ...]] = {"entities": ()}

    @callback
    def _async_text_states_changed(entity_ids: tuple[str, ...]) -> None:
        text_states_view["entities"] = entity_ids
        repairs_mod.async_set_text_states_issue(hass, entry, entity_ids)
        async_dispatcher_send(hass, SIGNAL_TEXT_STATES.format(entry.entry_id))

    def _publish_text_states() -> None:
        # hass.add_job statt eines direkten Aufrufs: Repair-Registry und Dispatcher brauchen den Event-Loop, und
        # der Aufrufer ist von dort nicht in jedem Fall garantiert (die Hilfsfunktionen sind thread-neutral
        # geschrieben). Das @callback oben bringt den Job in den Event-Loop (eine undekorierte Funktion schickte
        # add_job in den Executor). Als Tupel übergeben, damit der Job eine stabile Kopie sieht.
        hass.add_job(_async_text_states_changed, tuple(sorted(text_state_entities)))

    def _text_allowed(entity_id: str) -> bool:
        # Über Bereich/Gerät/Label oder ein Muster (sensor.*) kommt Text nur
        # für TEXT_STATE_DOMAINS mit (ROADMAP 1.29 — sonst kämen
        # Versionsnummern, Geräte-IDs & Co. mit); sonst nur einzeln gewählte.
        return text_allowed(
            entity_id,
            entity_id in filters.included_entities,
            app_capabilities["state"],
        )

    def _track_text_state(entity_id: str, is_text: bool) -> None:
        if is_text == (entity_id in text_state_entities):
            return
        if is_text:
            text_state_entities.add(entity_id)
            _LOGGER.warning(
                "Zeitarchiv archiviert %s noch nicht: der Zustand ist Text statt "
                "einer Zahl, und die App (Ziel=%s) kann Text-Zustände noch "
                "nicht annehmen. Nach einem Update der App geschieht das automatisch",
                entity_id,
                entry.title,
            )
        else:
            text_state_entities.discard(entity_id)
        if snapshot_done:
            _publish_text_states()

    def _enqueue_state(state: State, timestamp: float | None = None, *, reported: bool = False) -> bool:
        """Filtert und uebergibt einen aktuellen oder geaenderten Zustand.

        timestamp: Zeitpunkt statt last_updated (fuer state_reported, dort bleibt last_updated stehen).
        reported: unveraenderter, nur erneut gemeldeter Wert; die App speichert ihn nur fuer das Lebenszeichen."""
        if not hass_started:
            return False
        entity_id = state.entity_id
        domain = entity_id.split(".", 1)[0]
        if not filters.matches(entity_id):
            return False

        outage = app_capabilities["outages"] and is_outage(domain, state.state)
        allow_text = outage or _text_allowed(entity_id)
        is_text = is_text_state(domain, state.state)
        payload = build_event(
            entity_id=entity_id,
            domain=domain,
            state=state.state,
            state_class=state.attributes.get("state_class"),
            unit=state.attributes.get("unit_of_measurement"),
            timestamp=timestamp
            if timestamp is not None
            else state.last_updated.timestamp()
            if state.last_updated
            else time.time(),
            friendly_name=state.attributes.get("friendly_name"),
            decimal_places=decimal_places,
            allow_text=allow_text,
            state_label=_state_label(hass, state) if allow_text and is_text else None,
        )
        if payload is None:
            # Hinweis nur für einzeln ausgewählte Entitäten (dann kann die
            # App sie nur noch nicht annehmen) — über ein Muster getroffene
            # Text-Sensoren sind gewollt außen vor, eine Karte dafür wäre bei
            # breiten Mustern schlicht voll.
            if is_text and capabilities_known and entity_id in filters.included_entities:
                _track_text_state(entity_id, True)
            return False
        _track_text_state(entity_id, False)
        if reported:
            payload["reported"] = True
        if app_capabilities["outages"]:
            payload["outages"] = True
        if not outage:
            dropped.discard(entity_id)
        queue_writer.enqueue(payload)
        return True

    def _enqueue_outage(entity_id: str, timestamp: float) -> None:
        """Meldet, dass ein Messwert ab timestamp nicht mehr galt, ohne dass Home Assistant dafür einen Zustand hat."""
        domain = entity_id.split(".", 1)[0]
        if not app_capabilities["outages"] or not is_outage(domain, "unavailable"):
            return
        payload = build_event(
            entity_id=entity_id, domain=domain, state="unavailable", state_class=None, unit=None,
            timestamp=timestamp, allow_text=True,
        )
        if payload is not None:
            queue_writer.enqueue(payload)

    def _enqueue_current_outages() -> None:
        """Schickt den Beginn aller gerade laufenden Ausfälle (die App kann sie erst seit eben annehmen)."""
        for state in hass.states.async_all():
            if is_outage(state.domain, state.state):
                _enqueue_state(state, state.last_changed.timestamp())

    def _report_recording_gap() -> None:
        """Ausfälle, die beim Laden erkennbar sind; vor den aktuellen Werten, die sie wieder beenden.

        War Home Assistant aus, gilt die Zeit seit dem letzten Mithören als Ausfall. Ausgenommen sind Werte, die seitdem
        unverändert stehen (nur der Eintrag war deaktiviert). Nicht mehr ausgewählte oder verschwundene Entitäten
        fallen ab jetzt aus, sonst gälte ihr letzter Wert für immer weiter."""
        if not app_capabilities["outages"]:
            return
        now = time.time()
        gap = recorded_until if recorded_until and now - recorded_until > _RECORDING_GAP_SECONDS else None
        for entity_id in list(watermark):
            state = hass.states.get(entity_id)
            if state is None or not filters.matches(entity_id):
                _enqueue_outage(entity_id, now if gap is None else gap)
                dropped.add(entity_id)
                if state is not None:
                    del watermark[entity_id]
                    _save_watermark_later()
            elif gap is not None and state.last_updated.timestamp() > gap:
                _enqueue_outage(entity_id, gap)

    @callback
    def _report_deselected(entity_ids: Iterable[str]) -> None:
        """Über Label, Bereich oder Gerät abgewählte Entitäten fallen ab jetzt aus (wie in _report_recording_gap).

        Das wirkt ohne Neuladen; ohne die Meldung gälte der letzte Wert bis zum nächsten Laden weiter."""
        if not hass_started or not app_capabilities["outages"]:
            return
        now = time.time()
        for entity_id in entity_ids:
            _enqueue_outage(entity_id, now)
            dropped.add(entity_id)
            resent_ts.pop(entity_id, None)
            if watermark.pop(entity_id, None) is not None:
                _save_watermark_later()

    def _confirm_current_value(state: State) -> None:
        """Meldet den Wert einer neu ausgewählten Entität zusätzlich für jetzt.

        Ihr Zustand kann viel älter sein als der Ausfall, den das Abwählen ausgelöst hat; allein würde er ihn nicht
        beenden. Die App speichert den Wert dadurch nicht doppelt (reported)."""
        if app_capabilities["outages"] and not is_outage(state.domain, state.state):
            _enqueue_state(state, time.time(), reported=True)

    @callback
    def _handle_state_changed(event: Event[EventStateChangedData]) -> None:
        # @callback: läuft im Event-Loop. Ohne die Markierung schickte Home Assistant jedes state_changed des
        # ganzen Systems in den Executor, auch die, die der Filter gleich verwirft; zwei Änderungen derselben
        # Entität konnten die Queue in falscher Reihenfolge erreichen, und text_state_entities wurde aus mehreren
        # Threads verändert. Die Arbeit hier ist reine Speicherarbeit (Filter, Registry-Lesezugriffe,
        # put_nowait) und blockiert nichts.
        if not hass_started:
            return
        new_state: State | None = event.data.get("new_state")
        if new_state is None:
            # Entität entfernt oder umbenannt: Unter dieser ID kommt nichts mehr.
            entity_id = event.data["entity_id"]
            if filters.matches(entity_id):
                _enqueue_outage(entity_id, event.time_fired.timestamp())
            return

        # Home Assistant feuert state_changed auch bei reinen Attribut-
        # Änderungen und bei force_update. Solange der eigentliche Zustand
        # identisch ist, wäre ein weiterer Archivpunkt nur ein künstliches
        # Duplikat. Ein state_reported kommt dafür aber nie: Der Wert zählt
        # deshalb wie eines als erneut gemeldet (gedrosselt).
        old_state: State | None = event.data.get("old_state")
        if not is_state_value_change(
            old_state.state if old_state is not None else None, new_state.state
        ):
            _enqueue_reported(new_state, new_state.last_updated.timestamp())
            return
        _enqueue_state(new_state)

    reported_sent: dict[str, float] = {}

    def _enqueue_reported(state: State, reported_ts: float) -> None:
        """Unveraenderter Zahlenwert: hoechstens alle REPORTED_MIN_INTERVAL Sekunden je Entitaet weiterreichen."""
        entity_id = state.entity_id
        if reported_ts - reported_sent.get(entity_id, 0.0) < REPORTED_MIN_INTERVAL:
            return
        try:
            float(state.state)
        except (TypeError, ValueError):
            return
        if _enqueue_state(state, timestamp=reported_ts, reported=True):
            reported_sent[entity_id] = reported_ts

    @callback
    def _handle_state_reported(event: Event) -> None:
        """Unveraenderter Zahlenwert erneut gemeldet: hoechstens alle REPORTED_MIN_INTERVAL Sekunden je Entitaet.

        Home Assistant feuert dafuer kein state_changed, die App sah solche Zaehler deshalb nie wieder und konnte
        das Lebenszeichen des Wertaenderungsfilters nicht schreiben. Die App verwirft gleiche Werte selbst
        (Filter), bei ausgeschaltetem Filter gilt ihre Aufloesung; die Drosselung haelt nur die Queue klein.
        """
        if not hass_started:
            return
        new_state: State | None = event.data.get("new_state")
        if new_state is None:
            return
        last_reported = event.data.get("last_reported")
        reported_ts = (
            last_reported.timestamp()
            if hasattr(last_reported, "timestamp")
            else float(last_reported)
            if isinstance(last_reported, int | float)
            else time.time()
        )
        _enqueue_reported(new_state, reported_ts)

    @callback
    def _reported_filter(event_data: Mapping[str, Any]) -> bool:
        """Vorfilter fuer state_reported: Home Assistant verlangt fuer dieses Ereignis einen event_filter.

        Ohne ihn bricht hass.bus.async_listen mit "Event filter is required for event state_reported" ab und die
        Einrichtung scheitert. Der Filter laeuft fuer jede Meldung im Event-Loop, deshalb nur billige Pruefungen;
        Drosselung und Zahlenpruefung bleiben in _enqueue_reported.
        """
        return hass_started and event_data.get("new_state") is not None

    # Listener bewusst VOR dem Snapshot registrieren: Aendert sich ein Zustand
    # waehrend des Durchlaufs, geht das Live-Event nicht verloren. Ein eventuell
    # doppelt gesendeter identischer Zeitstempel wird von der App dedupliziert —
    # das bleibt das Sicherheitsnetz für den seltenen Rest-Fall (z. B. ein
    # Zustand, der sich exakt waehrend des Ladens aendert), der Regelfall
    # (ein Neuladen ohne echte Aenderungen seit dem letzten erfolgreichen
    # Batch) wird jetzt schon vorher ueber den Wasserstand ausgefiltert.
    remove_changed_listener = hass.bus.async_listen(EVENT_STATE_CHANGED, _handle_state_changed)
    remove_reported_listener = hass.bus.async_listen(
        EVENT_STATE_REPORTED, _handle_state_reported, event_filter=_reported_filter
    )

    def remove_listener() -> None:
        remove_changed_listener()
        remove_reported_listener()

    cleanups.append(remove_listener)

    def _already_sent(state: State) -> bool:
        return is_state_already_sent(
            state.last_updated.timestamp() if state.last_updated else None,
            watermark.get(state.entity_id),
        )

    @callback
    def _initial_snapshot(_hass: HomeAssistant | None = None) -> None:
        # @callback: läuft im Event-Loop. Ohne die Markierung schickte async_at_started die Funktion in einen
        # Executor-Thread, und Zustands-, Queue- und Timer-Zugriffe wären nicht thread-sicher.
        nonlocal snapshot_done, hass_started
        hass_started = True
        all_states = list(hass.states.async_all())
        _report_recording_gap()
        already_sent_count = sum(1 for state in all_states if _already_sent(state))
        initial_events = 0
        for state in all_states:
            if _already_sent(state) or not _enqueue_state(state):
                continue
            initial_events += 1
            if state.entity_id not in watermark:
                _confirm_current_value(state)
        snapshot_done = True
        if text_state_entities:
            _publish_text_states()
        if _prune_watermark(hass, watermark):
            _save_watermark_later()
        _LOGGER.info(
            "Zeitarchiv-Initialzustand beim Laden vorgemerkt · Ziel=%s · Events=%d · "
            "bereits gesendet (übersprungen)=%d",
            entry.title,
            initial_events,
            already_sent_count,
        )

    # Erst nach vollständigem HA-Start senden: Beim Neustart liefern Entitäten
    # kurz Rohwerte (z. B. Wh, bevor eine umgestellte Einheit greift) oder
    # "unavailable". Läuft HA schon (Neuladen der Integration), geschieht der
    # Snapshot sofort wie bisher.
    entry.async_on_unload(async_at_started(hass, _initial_snapshot))

    # Nachsenden für den Auswahl-Assistenten und Registry-Ereignisse (ROADMAP
    # 1.33): derselbe Weg wie state_changed, aber mit Wasserstand-Schutz wie
    # der Initial-Snapshot und ohne denselben Zustand zweimal einzureihen
    # (Assistent und Label-Ereignis treffen oft dieselbe Entität).
    def _resend_state(state: State) -> bool:
        if not hass_started:
            return False
        ts = state.last_updated.timestamp() if state.last_updated else None
        if _already_sent(state) or (ts is not None and resent_ts.get(state.entity_id) == ts):
            return False
        if not _enqueue_state(state):
            return False
        if state.entity_id not in watermark:
            _confirm_current_value(state)
        if ts is not None:
            resent_ts[state.entity_id] = ts
        return True

    entry.runtime_data = ZeitarchivRuntimeData(
        client=client,
        queue_writer=queue_writer,
        remove_listener=remove_listener,
        filters=filters,
        notices_coordinator=notices_coordinator,
        text_states=text_states_view,
        enqueue_state=_enqueue_state,
        stop_writer=_stop_writer,
    )

    def _sync_repairs() -> None:
        repairs_mod.async_sync_issues(
            hass, entry, (notices_coordinator.data or {}).get("notices", [])
        )

    @callback
    def _sync_capabilities() -> None:
        nonlocal capabilities_known
        data = notices_coordinator.data
        if not data or data.get("unauthenticated"):
            return
        had_state, had_outages = app_capabilities["state"], app_capabilities["outages"]
        available = capabilities_from(data)
        app_capabilities["state"] = "state" in available
        app_capabilities["outages"] = "outages" in available
        first_answer, capabilities_known = not capabilities_known, True
        if app_capabilities["outages"] and not had_outages and hass_started:
            _enqueue_current_outages()
        if first_answer and not app_capabilities["state"]:
            # Bis eben war offen, ob die App nur nicht erreichbar ist: den zurückgehaltenen Hinweis nachholen.
            for entity_id in sorted(filters.included_entities):
                current = hass.states.get(entity_id)
                if current is not None and is_text_state(current.domain, current.state):
                    _enqueue_state(current)
        if app_capabilities["state"] and not had_state:
            # Die App kann Text-Zustände jetzt annehmen (App-Update): den
            # aktuellen Zustand der bisher abgewiesenen Entitäten gleich
            # nachreichen, statt auf ihre nächste Änderung zu warten. Auch
            # die über Muster, Label, Bereich oder Gerät gewählten
            # (_text_allowed); für sie gab es keinen Hinweis.
            for current in hass.states.async_all():
                if is_text_state(current.domain, current.state) and _text_allowed(current.entity_id):
                    _enqueue_state(current)

    entry.async_on_unload(notices_coordinator.async_add_listener(_sync_capabilities))

    entry.async_on_unload(notices_coordinator.async_add_listener(_sync_repairs))
    # Erster Abruf bewusst mit async_refresh() statt
    # async_config_entry_first_refresh(): Letzteres würde bei Fehlschlag
    # (App unerreichbar, oder zu alte App-Version ohne /api/notices)
    # ConfigEntryNotReady auslösen und damit die GESAMTE Integration inkl.
    # Schreibpfad blockieren — für dieses optionale Zusatzfeature
    # unangemessen (siehe coordinator.py).
    await notices_coordinator.async_refresh()
    _sync_repairs()
    _setup_ai(hass, entry, client, notices_coordinator)
    selection = await _async_setup_selection(hass, entry, client, notices_coordinator, _resend_state)
    catalog_sender = CatalogSender(hass, entry, client, filters, selection)
    if selection is not None:
        selection.on_changed = lambda: entry.async_create_background_task(
            hass, catalog_sender.async_send_now(), "zeitarchiv_catalog_now"
        )
    _setup_registry_watch(hass, entry, filters, _resend_state, _report_deselected, catalog_sender, selection)

    def _send_catalog() -> None:
        entry.async_create_background_task(
            hass, catalog_sender.async_handle_notices(notices_coordinator.data), "zeitarchiv_catalog"
        )

    entry.async_on_unload(notices_coordinator.async_add_listener(_send_catalog))
    _send_catalog()

    hass.data.setdefault(_OPTIONS_SEEN, {})[entry.entry_id] = _reload_relevant(entry)
    entry.async_on_unload(entry.add_update_listener(_async_update_listener))
    # Erst NACH dem obigen runtime_data weiterreichen — sensor.py liest
    # genau diese Daten in seinem eigenen async_setup_entry.
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def _async_setup_selection(
    hass: HomeAssistant, entry: ZeitarchivConfigEntry, client: ZeitarchivClient,
    coordinator: ZeitarchivNoticesCoordinator, enqueue_state,
):
    """Auswahl-Assistent (ROADMAP 1.33): Ledger laden, ``manual_ha`` erkennen,
    Aufträge der App über den Meldungs-Abruf abholen. Ein Fehler hier lässt
    nur den Assistenten weg, nie den Schreibpfad."""
    try:
        from .selection_sync import SelectionManager  # noqa: PLC0415

        selection = SelectionManager(hass, entry, client, enqueue_state)
        await selection.async_setup()
    except Exception:  # noqa: BLE001
        _LOGGER.warning("Auswahl-Assistent von Zeitarchiv nicht verfügbar", exc_info=True)
        return None
    entry.async_on_unload(coordinator.async_add_listener(lambda: selection.handle_notices(coordinator.data)))
    selection.handle_notices(coordinator.data)
    return selection


def _setup_registry_watch(hass, entry, filters, resend_state, report_deselected, catalog_sender, selection) -> None:
    """Label-/Bereichs-/Geräte-Ereignisse (ROADMAP 1.33, Phase 2): neu erfasste
    Entitäten nachsenden, abgewählte als Ausfall melden, Katalog gedrosselt neu bauen. Die Listener meldet der
    Unload ab. Ein Fehler hier lässt nur diesen Zusatz weg."""
    try:
        from .registry_watch import RegistryWatcher  # noqa: PLC0415

        watcher = RegistryWatcher(hass, entry, filters, resend_state, report_deselected, catalog_sender, selection)
        watcher.async_start()
    except Exception:  # noqa: BLE001
        _LOGGER.warning("Registry-Ereignisse für Zeitarchiv nicht verfügbar", exc_info=True)
        return
    entry.async_on_unload(watcher.async_stop)


def _setup_ai(
    hass: HomeAssistant, entry: ZeitarchivConfigEntry, client: ZeitarchivClient,
    coordinator: ZeitarchivNoticesCoordinator,
) -> None:
    """Hält die LLM-API von Zeitarchiv im Takt mit dem KI-Schalter der App (ROADMAP 1.31).

    Der Import steht hier und nicht oben: ai.py braucht probatio und die neuen
    Tool-Bausteine und lässt sich auf Home Assistant vor 2026.10 gar nicht laden.
    Statt Kompatibilitätscode für voluptuous gibt es dort einmal einen Hinweis.
    """
    try:
        from . import ai as ai_mod  # noqa: PLC0415
    except (ImportError, AttributeError):
        _LOGGER.warning(
            "Der KI-Zugriff von Zeitarchiv braucht Home Assistant 2026.10 oder neuer "
            "und bleibt bis dahin ausgeschaltet"
        )
        return
    manager = ai_mod.ZeitarchivAiManager(hass, entry, client)
    entry.async_on_unload(manager.async_shutdown)
    entry.async_on_unload(coordinator.async_add_listener(lambda: manager.handle_notices(coordinator.data)))
    # Die Daten des ersten Abrufs sind schon da; der Listener meldet sich erst beim nächsten.
    manager.handle_notices(coordinator.data)


async def async_remove_entry(hass: HomeAssistant, entry: ZeitarchivConfigEntry) -> None:
    """Löscht den Wasserstand einer entfernten Verbindung aus .storage —
    sonst bliebe je gelöschtem Entry eine verwaiste Datei zurück."""
    await _watermark_store(hass, entry).async_remove()
    await _pending_store(hass, entry).async_remove()
    await _recording_store(hass, entry).async_remove()
    try:
        from .selection_sync import async_remove_store  # noqa: PLC0415

        await async_remove_store(hass, entry)
    except Exception:  # noqa: BLE001 — eine verwaiste Datei ist harmlos
        _LOGGER.debug("Auswahl-Ledger nicht entfernt", exc_info=True)


def _watermark_store(hass: HomeAssistant, entry: ConfigEntry) -> Store[dict[str, float]]:
    return Store(hass, _WATERMARK_STORAGE_VERSION, f"{DOMAIN}_{entry.entry_id}_watermark")


def _pending_store(hass: HomeAssistant, entry: ConfigEntry) -> Store[list[dict[str, Any]]]:
    # atomic_writes: mit fsync, sonst kann die Datei nach einem Stromausfall leer sein. Selten genug geschrieben.
    return Store(hass, _PENDING_STORAGE_VERSION, f"{DOMAIN}_{entry.entry_id}_pending", atomic_writes=True)


def _recording_store(hass: HomeAssistant, entry: ConfigEntry) -> Store[dict[str, Any]]:
    return Store(hass, _RECORDING_STORAGE_VERSION, f"{DOMAIN}_{entry.entry_id}_recording")


def _prune_watermark(hass: HomeAssistant, watermark: dict[str, float]) -> bool:
    """Entfernt Einträge von Entitäten, die es weder als Zustand noch in der Registry gibt.

    Ohne das wüchse die Datei mit jeder je gesendeten Entität. Die Registry zählt mit, weil beim Start Entitäten
    anderer Integrationen noch keinen Zustand haben, ihre Einträge aber bleiben sollen."""
    registry = er.async_get(hass)
    stale = [
        entity_id
        for entity_id in watermark
        if hass.states.get(entity_id) is None and registry.async_get(entity_id) is None
    ]
    for entity_id in stale:
        del watermark[entity_id]
    return bool(stale)


def _reload_relevant(entry: ZeitarchivConfigEntry) -> dict[str, Any]:
    """Verbindungsdaten und Optionen ohne die Freigabe der Karte: nur sie ändern, was beim
    Laden entsteht."""
    options: Mapping[str, Any] = entry.options
    return {
        "data": dict(entry.data),
        "options": {k: v for k, v in options.items() if k not in (CONF_CARD_SHARED_CHARTS, CONF_CARD_SHARED_TABLES)},
    }


async def _async_update_listener(hass: HomeAssistant, entry: ZeitarchivConfigEntry) -> None:
    """Lädt den Entry neu, wenn sich die Options-Flow-Filter ändern. Die Freigabe der Karte
    liest die Karte bei jeder Anfrage aus den Optionen; sie zu ändern braucht kein Neuladen
    (sonst zeigten alle Karten für den Moment "nicht geladen")."""
    if _reload_relevant(entry) == hass.data.get(_OPTIONS_SEEN, {}).get(entry.entry_id):
        return
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass: HomeAssistant, entry: ZeitarchivConfigEntry) -> bool:
    """Räumt Listener, Sensoren und Hintergrund-Thread beim Entfernen/Neuladen auf."""
    if not await hass.config_entries.async_unload_platforms(entry, PLATFORMS):
        return False
    data = entry.runtime_data
    data.remove_listener()
    # Erst den Worker beenden, dann die Repair-Karten räumen: In den Sekunden des Beendens kann er noch einen
    # Reauth oder eine Demo-Modus-Karte für den gerade entladenen Eintrag auslösen.
    if data.stop_writer is not None:
        stopped = await data.stop_writer()
    else:
        stopped = await hass.async_add_executor_job(data.queue_writer.stop)
    if not stopped:
        # Kein Grund, das Entladen scheitern zu lassen: Home Assistant könnte den Eintrag dann bis zum Neustart nicht
        # mehr laden, die Listener sind aber schon weg. Alles Offene ist gesichert (auch der Batch in der hängenden
        # Anfrage), der Worker endet nach ihr selbst, und doppelt Gesendetes verwirft die App über die event_id.
        _LOGGER.warning(
            "Zeitarchiv-Queue-Worker wartet noch auf eine Antwort der App und wird im Hintergrund beendet · Ziel=%s",
            entry.title,
        )
    # Sonst blieben Repair-Karten einer entfernten/neu geladenen Verbindung
    # verwaist stehen, bis zufällig dieselbe Meldung erneut aktiv wird.
    repairs_mod.async_clear_issues(hass, entry)
    return True


def _state_label(hass: HomeAssistant, state: State) -> str | None:
    """HA-Übersetzung eines Text-Zustands (z. B. "heat" → "Heizen"), oder
    None, wenn HA keine kennt. Dieselben Schlüssel wie der Template-Filter
    state_translated, aber je eine gezielte Abfrage für genau eine
    Integration statt der dort zusammengeführten Übersetzungen aller
    geladenen Integrationen — das läuft hier bei jeder Zustandsänderung.
    Liest nur den Übersetzungs-Cache, lädt nichts nach."""
    domain = state.domain
    language = hass.config.language
    registry_entry = er.async_get(hass).async_get(state.entity_id)
    if registry_entry is not None and registry_entry.translation_key:
        platform = registry_entry.platform
        translations = async_get_cached_translations(hass, language, "entity", platform)
        key = f"component.{platform}.entity.{domain}.{registry_entry.translation_key}.state.{state.state}"
        if key in translations:
            return translations[key]
    translations = async_get_cached_translations(hass, language, "entity_component", domain)
    device_class = state.attributes.get("device_class")
    for group in ((device_class,) if device_class else ()) + ("_",):
        key = f"component.{domain}.entity_component.{group}.state.{state.state}"
        if key in translations:
            return translations[key]
    return None


def _resolve_filters(hass: HomeAssistant, options: dict) -> ArchiveFilterMatcher:
    """Erstellt einen Matcher auf den live aktualisierten HA-Registries."""
    return ArchiveFilterMatcher(
        options,
        er.async_get(hass),
        dr.async_get(hass),
        ar.async_get(hass),
    )


def _known_entity_ids(hass: HomeAssistant) -> set[str]:
    """Liefert Registry- und State-IDs für die Domain-Altlastmigration."""
    registry = er.async_get(hass)
    return {state.entity_id for state in hass.states.async_all()} | {
        entry.entity_id for entry in registry.entities.values()
    }


def _migrate_legacy_domain_options(
    hass: HomeAssistant, options: dict[str, object]
) -> dict[str, object]:
    """Entfernt den früheren Domainfilter mit bestandserhaltender Auflösung."""
    return migrate_legacy_domains(options, _known_entity_ids(hass))
