"""Ausfälle von Messwerten: unavailable/unknown, entfernte oder abgewählte Entitäten und die Zeit, in der Home
Assistant aus war, gehen als state "unavailable" an die App, sobald sie das annimmt."""

from __future__ import annotations

import time
from datetime import timedelta
from typing import Any
from unittest.mock import MagicMock, patch

import pytest
from homeassistant.const import EVENT_HOMEASSISTANT_STOP
from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers import label_registry as lr
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed

from custom_components.zeitarchiv.api import ZeitarchivApiError
from custom_components.zeitarchiv.const import CONF_ENTITY_PATTERNS, CONF_LABELS, DOMAIN
from custom_components.zeitarchiv.pending_buffer import CHECK_SECONDS

from .conftest import NOTICES, wait_for_events

POWER = "sensor.leistung"
OTHER = "sensor.andere"
W = {"unit_of_measurement": "W", "state_class": "measurement"}


@pytest.fixture
def app_with_outages(mock_client: MagicMock) -> MagicMock:
    mock_client.test_connection.return_value = frozenset({"state", "outages"})
    mock_client.get_notices.return_value = {**NOTICES, "capabilities": ["state", "outages"]}
    return mock_client


async def _setup(hass: HomeAssistant, entry: MockConfigEntry, patterns: tuple[str, ...] = (POWER, OTHER)) -> None:
    # Über ein Muster statt einzeln gewählt: einzeln Gewähltes schickt unavailable schon für Text-Zustände.
    hass.config_entries.async_update_entry(entry, options={CONF_ENTITY_PATTERNS: list(patterns)})
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


def _store(hass_storage: dict[str, Any], entry: MockConfigEntry, name: str, data: dict) -> None:
    key = f"{DOMAIN}_{entry.entry_id}_{name}"
    hass_storage[key] = {"version": 1, "minor_version": 1, "key": key, "data": data}


def _short(events: list[dict], entity_id: str = POWER) -> list:
    return [event.get("state", event.get("value")) for event in events if event["entity_id"] == entity_id]


async def test_outage_and_return_are_sent(
    hass: HomeAssistant, app_with_outages: MagicMock, written: list[dict], unload_after_test: MockConfigEntry,
) -> None:
    await _setup(hass, unload_after_test)
    hass.states.async_set(POWER, "5", W)
    hass.states.async_set(POWER, "unavailable", W)
    hass.states.async_set(POWER, "5", W)
    hass.states.async_set("switch.pumpe", "unavailable")
    await wait_for_events(hass, written, 3)
    assert _short(written) == [5.0, "unavailable", 5.0]
    assert all(event["outages"] for event in written)
    assert written[1]["ts"] == pytest.approx(time.time(), abs=10)


async def test_older_app_gets_nothing_new(
    hass: HomeAssistant, mock_client: MagicMock, written: list[dict], unload_after_test: MockConfigEntry,
) -> None:
    mock_client.test_connection.return_value = frozenset({"state"})
    mock_client.get_notices.return_value = {**NOTICES, "capabilities": ["state"]}
    await _setup(hass, unload_after_test)
    hass.states.async_set(POWER, "5", W)
    hass.states.async_set(POWER, "unavailable", W)
    hass.states.async_remove(POWER)
    hass.states.async_set(OTHER, "6", W)
    await wait_for_events(hass, written, 2)
    assert [event["value"] for event in written] == [5.0, 6.0]
    assert not any("outages" in event for event in written)


async def test_removed_entity_is_an_outage(
    hass: HomeAssistant, app_with_outages: MagicMock, written: list[dict], unload_after_test: MockConfigEntry,
) -> None:
    await _setup(hass, unload_after_test)
    hass.states.async_set(POWER, "5", W)
    hass.states.async_remove(POWER)
    await wait_for_events(hass, written, 2)
    assert _short(written) == [5.0, "unavailable"]


async def test_app_update_sends_running_outages(
    hass: HomeAssistant, mock_client: MagicMock, written: list[dict], unload_after_test: MockConfigEntry,
) -> None:
    mock_client.test_connection.return_value = frozenset({"state"})
    mock_client.get_notices.return_value = {**NOTICES, "capabilities": ["state"]}
    hass.states.async_set(POWER, "unavailable", W)
    await _setup(hass, unload_after_test)
    assert written == []
    mock_client.get_notices.return_value = {**NOTICES, "capabilities": ["state", "outages"]}
    await unload_after_test.runtime_data.notices_coordinator.async_refresh()
    await wait_for_events(hass, written, 1)
    assert _short(written) == ["unavailable"]


@pytest.mark.parametrize("app_reachable", [True, False])
async def test_time_without_home_assistant_is_an_outage(
    hass: HomeAssistant, hass_storage: dict[str, Any], app_with_outages: MagicMock, written: list[dict],
    unload_after_test: MockConfigEntry, app_reachable: bool,
) -> None:
    """Auch wenn die App beim Start noch nicht antwortet: Die Fähigkeit ist gemerkt."""
    stopped = time.time() - 3600
    _store(hass_storage, unload_after_test, "watermark", {POWER: stopped - 9000})
    _store(hass_storage, unload_after_test, "recording", {"until": stopped, "outages": True})
    if not app_reachable:
        app_with_outages.test_connection.side_effect = ZeitarchivApiError("aus")
        app_with_outages.get_notices.side_effect = ZeitarchivApiError("aus")
    hass.states.async_set(POWER, "5", W)
    await _setup(hass, unload_after_test)
    await wait_for_events(hass, written, 2)
    assert _short(written) == ["unavailable", 5.0]
    assert written[0]["ts"] == stopped


async def test_after_a_crash_the_newest_sent_value_counts(
    hass: HomeAssistant, hass_storage: dict[str, Any], app_with_outages: MagicMock, written: list[dict],
    unload_after_test: MockConfigEntry,
) -> None:
    last = time.time() - 3600
    _store(hass_storage, unload_after_test, "watermark", {POWER: last - 9000, OTHER: last})
    _store(hass_storage, unload_after_test, "recording", {"until": last - 50_000, "outages": True})
    hass.states.async_set(POWER, "5", W)
    hass.states.async_set(OTHER, "6", W)
    await _setup(hass, unload_after_test)
    await wait_for_events(hass, written, 4)
    assert [event["ts"] for event in written if event.get("state")] == [last + 60, last + 60]


async def test_a_usual_restart_is_no_outage(
    hass: HomeAssistant, hass_storage: dict[str, Any], app_with_outages: MagicMock, written: list[dict],
    unload_after_test: MockConfigEntry,
) -> None:
    _store(hass_storage, unload_after_test, "watermark", {POWER: time.time() - 9000})
    _store(hass_storage, unload_after_test, "recording", {"until": time.time() - 120, "outages": True})
    hass.states.async_set(POWER, "5", W)
    await _setup(hass, unload_after_test)
    await wait_for_events(hass, written, 1)
    assert _short(written) == [5.0]


async def test_values_unchanged_while_the_entry_was_disabled_are_no_outage(
    hass: HomeAssistant, hass_storage: dict[str, Any], app_with_outages: MagicMock, written: list[dict],
    unload_after_test: MockConfigEntry,
) -> None:
    long_ago = float(int(time.time()) - 9000)  # ganze Sekunden: Home Assistant rundet auf Mikrosekunden
    hass.states.async_set(POWER, "5", W, timestamp=long_ago)
    _store(hass_storage, unload_after_test, "watermark", {POWER: long_ago})
    _store(hass_storage, unload_after_test, "recording", {"until": time.time() - 3600, "outages": True})
    await _setup(hass, unload_after_test)
    hass.states.async_set(OTHER, "6", W)
    await wait_for_events(hass, written, 1)
    assert _short(written) == []


async def test_deselecting_and_selecting_again(
    hass: HomeAssistant, app_with_outages: MagicMock, written: list[dict], unload_after_test: MockConfigEntry,
) -> None:
    old = time.time() - 500
    await _setup(hass, unload_after_test)
    hass.states.async_set(POWER, "5", W, timestamp=old)
    await wait_for_events(hass, written, 1)

    hass.config_entries.async_update_entry(unload_after_test, options={CONF_ENTITY_PATTERNS: [OTHER]})
    await hass.async_block_till_done()
    await wait_for_events(hass, written, 2)
    assert _short(written) == [5.0, "unavailable"]

    hass.config_entries.async_update_entry(unload_after_test, options={CONF_ENTITY_PATTERNS: [POWER, OTHER]})
    await hass.async_block_till_done()
    await wait_for_events(hass, written, 4)
    # Der alte Zeitstempel allein würde den Ausfall nicht beenden, deshalb zusätzlich der Wert für jetzt.
    assert _short(written)[2:] == [5.0, 5.0]
    assert written[2]["ts"] == pytest.approx(old)
    assert written[3]["reported"] and written[3]["ts"] > written[1]["ts"]


async def test_stopping_remembers_the_time_and_the_capability(
    hass: HomeAssistant, hass_storage: dict[str, Any], app_with_outages: MagicMock, written: list[dict],
    unload_after_test: MockConfigEntry,
) -> None:
    await _setup(hass, unload_after_test)
    hass.bus.async_fire(EVENT_HOMEASSISTANT_STOP)
    await hass.async_block_till_done()
    key = f"{DOMAIN}_{unload_after_test.entry_id}_recording"
    saved = hass_storage[key]["data"]
    assert saved["outages"] is True and saved["state"] is True
    assert saved["until"] == pytest.approx(time.time(), abs=10)
    assert await hass.config_entries.async_remove(unload_after_test.entry_id)
    assert key not in hass_storage


async def test_removing_a_label_is_an_outage_without_a_reload(
    hass: HomeAssistant, app_with_outages: MagicMock, written: list[dict], unload_after_test: MockConfigEntry,
) -> None:
    """Ein Label wirkt sofort. Ohne die Meldung gälte der letzte Wert bis zum nächsten Laden weiter."""
    entry = unload_after_test
    registry = er.async_get(hass)
    label = lr.async_get(hass).async_create("Archiv").label_id
    entity_id = registry.async_get_or_create("sensor", "test", "leistung", suggested_object_id="leistung").entity_id
    registry.async_update_entity(entity_id, labels={label})
    hass.states.async_set(entity_id, "5", W, timestamp=time.time() - 500)
    hass.config_entries.async_update_entry(entry, options={CONF_LABELS: [label]})
    assert await hass.config_entries.async_setup(entry.entry_id)
    await wait_for_events(hass, written, 2)  # Wert und seine Bestätigung für jetzt
    count = len(written)

    async def _flush() -> None:
        async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=6))
        await hass.async_block_till_done(wait_background_tasks=True)

    registry.async_update_entity(entity_id, labels=set())
    await hass.async_block_till_done()
    await _flush()
    await wait_for_events(hass, written, count + 1)
    assert _short(written, entity_id)[count:] == ["unavailable"]

    registry.async_update_entity(entity_id, labels={label})
    await hass.async_block_till_done()
    await _flush()
    await wait_for_events(hass, written, count + 3)
    assert _short(written, entity_id)[count:] == ["unavailable", 5.0, 5.0]
    assert written[-1]["reported"] and written[-1]["ts"] >= written[count]["ts"]


async def test_removing_the_label_of_a_state_that_appeared_after_loading_is_an_outage(
    hass: HomeAssistant, app_with_outages: MagicMock, written: list[dict], unload_after_test: MockConfigEntry,
) -> None:
    """Beim Start von Home Assistant kommen viele Zustände erst nach dem Laden des Eintrags."""
    entry = unload_after_test
    registry = er.async_get(hass)
    label = lr.async_get(hass).async_create("Archiv").label_id
    entity_id = registry.async_get_or_create("sensor", "test", "leistung", suggested_object_id="leistung").entity_id
    registry.async_update_entity(entity_id, labels={label})
    hass.config_entries.async_update_entry(entry, options={CONF_LABELS: [label]})
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    hass.states.async_set(entity_id, "5", W)
    await wait_for_events(hass, written, 1)

    registry.async_update_entity(entity_id, labels=set())
    await hass.async_block_till_done()
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=6))
    await hass.async_block_till_done(wait_background_tasks=True)
    await wait_for_events(hass, written, 2)
    assert _short(written, entity_id) == [5.0, "unavailable"]


async def test_a_crash_while_the_app_is_away_keeps_the_values(
    hass: HomeAssistant, hass_storage: dict[str, Any], app_with_outages: MagicMock, unload_after_test: MockConfigEntry,
) -> None:
    """Der Puffer liegt auf der Platte, und „mitgehört bis“ mit ihm: Der Ausfall beginnt nach den geretteten Werten."""
    app_with_outages.write_batch.side_effect = RuntimeError("App nicht erreichbar")
    _store(hass_storage, unload_after_test, "watermark", {POWER: time.time() - 40_000})
    hass.states.async_set(POWER, "5", W)
    await _setup(hass, unload_after_test)
    with patch("custom_components.zeitarchiv.pending_buffer.WAIT_SECONDS", 0):
        for step in (1, 2):
            async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=step * (CHECK_SECONDS + 1)))
            await hass.async_block_till_done()
    # Der Stand auf der Platte, wie ihn ein Absturz hinterließe: ohne Stopp, eine Stunde später neu gestartet.
    crashed = {
        name: hass_storage[f"{DOMAIN}_{unload_after_test.entry_id}_{name}"]["data"] for name in ("pending", "recording")
    }
    assert _short(crashed["pending"])[-1] == 5.0
    assert await hass.config_entries.async_unload(unload_after_test.entry_id)
    until = crashed["recording"]["until"] - 3600
    assert crashed["pending"][-1]["ts"] - 3600 <= until
    _store(hass_storage, unload_after_test, "pending", [{**e, "ts": e["ts"] - 3600} for e in crashed["pending"]])
    _store(hass_storage, unload_after_test, "recording", {**crashed["recording"], "until": until})
    _store(hass_storage, unload_after_test, "watermark", {POWER: until - 40_000})

    written: list[dict] = []
    app_with_outages.write_batch.side_effect = written.extend
    hass.states.async_set(POWER, "7", W)
    assert await hass.config_entries.async_setup(unload_after_test.entry_id)
    await wait_for_events(hass, written, len(crashed["pending"]) + 2)
    assert _short(written)[-3:] == [5.0, "unavailable", 7.0]
    assert [event["ts"] for event in written if event.get("state") == "unavailable"][-1] == until
