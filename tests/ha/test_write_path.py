"""Schreibpfad: state_changed → Filter → Queue-Writer → App, samt Wasserstand,
Text-Zuständen und Migration der alten Domainfilter."""

from __future__ import annotations

from typing import Any
from unittest.mock import MagicMock, patch

import pytest
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers import issue_registry as ir
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.zeitarchiv.api import ZeitarchivApiError
from custom_components.zeitarchiv.const import CONF_ENTITIES, CONF_ENTITY_PATTERNS, DOMAIN

from .conftest import ENTRY_DATA, NOTICES, wait_for_events

SELECTED = "sensor.temperatur"


async def _setup(hass: HomeAssistant, entry: MockConfigEntry, **options: Any) -> None:
    hass.config_entries.async_update_entry(
        entry, options={CONF_ENTITIES: [SELECTED], **options}
    )
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


async def test_snapshot_and_changes_of_selected_entities_are_sent(
    hass: HomeAssistant,
    mock_client: MagicMock,
    written: list[dict],
    unload_after_test: MockConfigEntry,
) -> None:
    hass.states.async_set(SELECTED, "21.5", {"unit_of_measurement": "°C"})
    hass.states.async_set("sensor.nicht_gewaehlt", "3")

    await _setup(hass, unload_after_test)
    await wait_for_events(hass, written, 1)
    assert [(e["entity_id"], e["value"]) for e in written] == [(SELECTED, 21.5)]

    # Reine Attributänderung: kein neuer Archivpunkt, der Wert zählt nur als erneut gemeldet.
    hass.states.async_set(SELECTED, "21.5", {"unit_of_measurement": "°C", "x": 1})
    hass.states.async_set(SELECTED, "22.25", {"unit_of_measurement": "°C"})
    hass.states.async_set("sensor.nicht_gewaehlt", "4")
    await wait_for_events(hass, written, 3)

    assert [(e["entity_id"], e["value"], e.get("reported")) for e in written] == [
        (SELECTED, 21.5, None),
        (SELECTED, 21.5, True),
        (SELECTED, 22.25, None),
    ]


async def test_unchanged_values_reported_as_changes_count_as_reported_and_are_throttled(
    hass: HomeAssistant,
    mock_client: MagicMock,
    written: list[dict],
    unload_after_test: MockConfigEntry,
) -> None:
    """force_update und wechselnde Attribute (last_seen) feuern state_changed, nie state_reported."""
    hass.states.async_set(SELECTED, "5", {"seq": 0})
    await _setup(hass, unload_after_test)
    await wait_for_events(hass, written, 1)

    for seq in (0, 1, 2):
        hass.states.async_set(SELECTED, "5", {"seq": seq}, force_update=True)
    hass.states.async_set(SELECTED, "6")
    await wait_for_events(hass, written, 3)
    assert [(e["value"], e.get("reported")) for e in written] == [(5.0, None), (5.0, True), (6.0, None)]


async def test_watermark_skips_already_sent_values_after_reload(
    hass: HomeAssistant,
    hass_storage: dict[str, Any],
    mock_client: MagicMock,
    written: list[dict],
    unload_after_test: MockConfigEntry,
) -> None:
    hass.states.async_set(SELECTED, "21.5")
    await _setup(hass, unload_after_test)
    await wait_for_events(hass, written, 1)
    key = f"{DOMAIN}_{unload_after_test.entry_id}_watermark"

    # Der Wasserstand wird verzögert geschrieben (siehe _WATERMARK_SAVE_DELAY), beim Entladen aber sofort —
    # das Neuladen liest die Datei.
    assert await hass.config_entries.async_reload(unload_after_test.entry_id)
    await hass.async_block_till_done()
    assert SELECTED in hass_storage[key]["data"]

    # Unveränderter Zustand seit dem letzten bestätigten Batch: kein Duplikat.
    assert len(written) == 1


async def test_text_states_raise_repair_and_binary_sensor(
    hass: HomeAssistant,
    mock_client: MagicMock,
    written: list[dict],
    unload_after_test: MockConfigEntry,
) -> None:
    hass.states.async_set(SELECTED, "Idle")
    await _setup(hass, unload_after_test)

    issue_id = f"{unload_after_test.entry_id}_text_states"
    issue = ir.async_get(hass).async_get_issue(DOMAIN, issue_id)
    assert issue is not None
    assert issue.translation_placeholders["entities"] == SELECTED
    sensor_id = er.async_get(hass).async_get_entity_id(
        "binary_sensor", DOMAIN, f"{unload_after_test.entry_id}_text_states"
    )
    state = hass.states.get(sensor_id)
    assert state.state == "on"
    assert state.attributes["entities"] == [SELECTED]
    assert written == []

    hass.states.async_set(SELECTED, "20")
    await wait_for_events(hass, written, 1)

    assert ir.async_get(hass).async_get_issue(DOMAIN, issue_id) is None
    assert hass.states.get(sensor_id).state == "off"


async def test_selected_text_states_are_sent_when_the_app_accepts_them(
    hass: HomeAssistant,
    mock_client: MagicMock,
    written: list[dict],
    unload_after_test: MockConfigEntry,
) -> None:
    mock_client.test_connection.return_value = frozenset({"state"})
    # Die minütliche Meldungsabfrage führt die Fähigkeit nach — ohne das Feld
    # hieße ihre Antwort "ältere App" und schaltete Text wieder ab.
    mock_client.get_notices.return_value = {**NOTICES, "capabilities": ["state"]}
    hass.states.async_set(SELECTED, "Idle")
    await _setup(hass, unload_after_test)
    await wait_for_events(hass, written, 1)

    assert written[0]["state"] == "Idle"
    assert "value" not in written[0]
    issue_id = f"{unload_after_test.entry_id}_text_states"
    assert ir.async_get(hass).async_get_issue(DOMAIN, issue_id) is None

    hass.states.async_set(SELECTED, "unavailable")
    await wait_for_events(hass, written, 2)
    assert written[1]["state"] == "unavailable"


async def test_pattern_matched_text_states_are_neither_sent_nor_flagged(
    hass: HomeAssistant,
    mock_client: MagicMock,
    written: list[dict],
    unload_after_test: MockConfigEntry,
) -> None:
    mock_client.test_connection.return_value = frozenset({"state"})
    mock_client.get_notices.return_value = {**NOTICES, "capabilities": ["state"]}
    hass.states.async_set(SELECTED, "21.5")
    hass.states.async_set("sensor.addon_version", "6.3.0")
    hass.states.async_set("sensor.addon_strom", "3")
    await _setup(hass, unload_after_test, **{CONF_ENTITY_PATTERNS: ["sensor.addon_*"]})
    await wait_for_events(hass, written, 2)

    assert sorted(e["entity_id"] for e in written) == ["sensor.addon_strom", SELECTED]
    issue_id = f"{unload_after_test.entry_id}_text_states"
    assert ir.async_get(hass).async_get_issue(DOMAIN, issue_id) is None


async def test_capability_from_notices_sends_the_waiting_text_state(
    hass: HomeAssistant,
    mock_client: MagicMock,
    written: list[dict],
    unload_after_test: MockConfigEntry,
) -> None:
    """App-Update im laufenden Betrieb: /api/notices meldet "state" — die
    bisher abgewiesene Entität geht sofort hinaus, die Karte verschwindet."""
    mock_client.test_connection.return_value = frozenset()
    hass.states.async_set(SELECTED, "Idle")
    await _setup(hass, unload_after_test)
    issue_id = f"{unload_after_test.entry_id}_text_states"
    assert ir.async_get(hass).async_get_issue(DOMAIN, issue_id) is not None

    mock_client.get_notices.return_value = {**NOTICES, "capabilities": ["state"]}
    await unload_after_test.runtime_data.notices_coordinator.async_refresh()
    await wait_for_events(hass, written, 1)

    assert written[0]["state"] == "Idle"
    assert ir.async_get(hass).async_get_issue(DOMAIN, issue_id) is None


async def _setup_with_app_down(
    hass: HomeAssistant, mock_client: MagicMock, entry: MockConfigEntry, written: list[dict]
) -> None:
    down = ZeitarchivApiError("weg")
    mock_client.test_connection.side_effect = down
    mock_client.get_notices.side_effect = down
    mock_client.write_batch.side_effect = down
    hass.states.async_set("climate.einzeln", "heat")
    hass.states.async_set("climate.muster_bad", "heat")
    hass.config_entries.async_update_entry(
        entry, options={CONF_ENTITIES: ["climate.einzeln"], CONF_ENTITY_PATTERNS: ["climate.muster_*"]})
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    hass.states.async_set("climate.einzeln", "off")
    hass.states.async_set("climate.muster_bad", "off")
    await hass.async_block_till_done()
    assert ir.async_get(hass).async_get_issue(DOMAIN, f"{entry.entry_id}_text_states") is None


async def _app_returns(
    mock_client: MagicMock, entry: MockConfigEntry, written: list[dict], capabilities: list[str]
) -> None:
    mock_client.get_notices.side_effect = None
    mock_client.get_notices.return_value = {**NOTICES, "capabilities": capabilities}
    mock_client.write_batch.side_effect = written.extend
    await entry.runtime_data.notices_coordinator.async_refresh()


@pytest.mark.parametrize("remembered", [{"state": True, "outages": True}, {"outages": True}])
async def test_text_states_are_buffered_while_the_app_is_not_up_yet(
    hass: HomeAssistant, hass_storage: dict[str, Any], mock_client: MagicMock, written: list[dict],
    unload_after_test: MockConfigEntry, remembered: dict[str, bool],
) -> None:
    """Home Assistant ist nach einem Neustart oft vor der App da; Zahlen wurden gepuffert, Text fiel weg."""
    key = f"{DOMAIN}_{unload_after_test.entry_id}_recording"
    hass_storage[key] = {"version": 1, "minor_version": 1, "key": key, "data": remembered}
    await _setup_with_app_down(hass, mock_client, unload_after_test, written)
    await _app_returns(mock_client, unload_after_test, written, ["state", "outages"])
    await wait_for_events(hass, written, 6)  # je Entität zwei Zustände und die Bestätigung des ersten (reported)
    for entity_id in ("climate.einzeln", "climate.muster_bad"):
        sent = [e["state"] for e in written if e["entity_id"] == entity_id and not e.get("reported")]
        assert sent == ["heat", "off"]


async def test_the_first_answer_of_the_app_sends_every_waiting_text_state(
    hass: HomeAssistant, mock_client: MagicMock, written: list[dict], unload_after_test: MockConfigEntry,
) -> None:
    """Ohne gemerkte Fähigkeit bleibt der jetzige Zustand, auch für über ein Muster Gewähltes."""
    await _setup_with_app_down(hass, mock_client, unload_after_test, written)
    await _app_returns(mock_client, unload_after_test, written, ["state"])
    await wait_for_events(hass, written, 2)
    assert sorted((e["entity_id"], e["state"]) for e in written) == [("climate.einzeln", "off"), ("climate.muster_bad", "off")]


async def test_an_older_app_still_raises_the_repair_once_it_answers(
    hass: HomeAssistant, mock_client: MagicMock, written: list[dict], unload_after_test: MockConfigEntry,
) -> None:
    await _setup_with_app_down(hass, mock_client, unload_after_test, written)
    await _app_returns(mock_client, unload_after_test, written, [])
    await hass.async_block_till_done()
    issue = ir.async_get(hass).async_get_issue(DOMAIN, f"{unload_after_test.entry_id}_text_states")
    assert issue is not None and issue.translation_placeholders["entities"] == "climate.einzeln"
    assert written == []


async def test_migration_replaces_legacy_domains_with_entities(
    hass: HomeAssistant, mock_client: MagicMock
) -> None:
    hass.states.async_set("sensor.alt", "1")
    entry = MockConfigEntry(
        domain=DOMAIN, version=1, data=dict(ENTRY_DATA), options={"domains": ["sensor"]}
    )
    entry.add_to_hass(hass)

    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()

    assert entry.version == 2
    assert "domains" not in entry.options
    assert "sensor.alt" in entry.options[CONF_ENTITIES]
    assert await hass.config_entries.async_unload(entry.entry_id)


async def test_migration_from_future_version_fails(
    hass: HomeAssistant, mock_client: MagicMock
) -> None:
    entry = MockConfigEntry(domain=DOMAIN, version=3, data=dict(ENTRY_DATA))
    entry.add_to_hass(hass)

    assert not await hass.config_entries.async_setup(entry.entry_id)

    assert entry.state is ConfigEntryState.MIGRATION_ERROR


async def test_unload_succeeds_while_a_request_is_still_hanging(
    hass: HomeAssistant, loaded_entry: MockConfigEntry
) -> None:
    writer = loaded_entry.runtime_data.queue_writer
    real_stop = writer.stop
    with patch.object(writer, "stop", return_value=False):
        # Ein FAILED_UNLOAD ließe sich bis zum Neustart von Home Assistant nicht mehr laden.
        assert await hass.config_entries.async_unload(loaded_entry.entry_id)
    assert loaded_entry.state is ConfigEntryState.NOT_LOADED
    # Den Thread trotzdem beenden, sonst bliebe er über den Test hinaus stehen.
    await hass.async_add_executor_job(real_stop)
