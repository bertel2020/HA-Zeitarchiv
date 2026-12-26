"""Das vom Auswahl-Assistenten verwaltete Label gegen die echten Registries."""

from __future__ import annotations

import time
from datetime import timedelta
from typing import Any
from unittest.mock import MagicMock, patch

from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers import label_registry as lr
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed

from custom_components.zeitarchiv.const import CONF_LABELS, DOMAIN
from custom_components.zeitarchiv.selection_apply import apply_jobs
from custom_components.zeitarchiv.selection_ledger import empty_ledger
from custom_components.zeitarchiv.selection_sync import HaSelectionPorts, selection_store

from .conftest import ENTRY_DATA, NOTICES

_CLIENT = "custom_components.zeitarchiv.api.ZeitarchivClient"


def _job(job_id: str, entity_id: str, action: str = "add") -> dict[str, Any]:
    return {"id": job_id, "action": action, "source": "assistant", "mode": "label", "entity_ids": [entity_id]}


def _entry(hass: HomeAssistant, title: str) -> MockConfigEntry:
    entry = MockConfigEntry(domain=DOMAIN, version=2, title=title, data=dict(ENTRY_DATA))
    entry.add_to_hass(hass)
    return entry


def _apply(hass: HomeAssistant, entry: MockConfigEntry, ledger: dict[str, Any], job: dict[str, Any]) -> dict[str, Any]:
    ports = HaSelectionPorts(hass, entry)
    outcome = apply_jobs([job], entry.options, ledger, ports, time.time())
    hass.config_entries.async_update_entry(entry, options=outcome.options)
    return outcome.acks[0]["results"]


async def test_two_connections_get_a_label_each(hass: HomeAssistant) -> None:
    registry = er.async_get(hass)
    for name in ("a", "b"):
        registry.async_get_or_create("sensor", "test", name, suggested_object_id=name)
    prod, test = _entry(hass, "Zeitarchiv (Produktiv)"), _entry(hass, "Zeitarchiv (Test)")
    prod_ledger, test_ledger = empty_ledger(), empty_ledger()
    _apply(hass, prod, prod_ledger, _job("p1", "sensor.a"))
    _apply(hass, test, test_ledger, _job("t1", "sensor.b"))

    labels = lr.async_get(hass)
    assert labels.async_get_label(prod_ledger["label_id"]).name == "Zeitarchiv"
    assert labels.async_get_label(test_ledger["label_id"]).name == "Zeitarchiv (Test)"
    prod_ports, test_ports = HaSelectionPorts(hass, prod), HaSelectionPorts(hass, test)
    assert prod_ports.is_selected("sensor.a", prod.options) and not prod_ports.is_selected("sensor.b", prod.options)
    assert test_ports.is_selected("sensor.b", test.options) and not test_ports.is_selected("sensor.a", test.options)

    _apply(hass, test, test_ledger, _job("t2", "sensor.a", "remove"))
    assert prod_ports.is_selected("sensor.a", prod.options)


async def test_a_label_of_the_user_is_only_adopted_when_it_is_already_selected(hass: HomeAssistant) -> None:
    own = lr.async_get(hass).async_create("Zeitarchiv").label_id
    entry = _entry(hass, "Zeitarchiv")
    assert HaSelectionPorts(hass, entry).ensure_label(None) != own
    hass.config_entries.async_update_entry(entry, options={CONF_LABELS: [own]})
    assert HaSelectionPorts(hass, entry).ensure_label(None) == own


async def test_an_own_removal_is_not_logged_as_a_manual_change(
    hass: HomeAssistant, mock_client: MagicMock, unload_after_test: MockConfigEntry
) -> None:
    entry = unload_after_test
    registry = er.async_get(hass)
    entity_id = registry.async_get_or_create("sensor", "test", "x", suggested_object_id="x").entity_id
    hass.states.async_set(entity_id, "1")
    notices = {**NOTICES, "capabilities": ["selection"], "selection_rev": 1}
    mock_client.get_notices.return_value = notices
    jobs = [_job("job-add", entity_id)]

    def fetch(_self: Any) -> list[dict[str, Any]]:
        # Wie im Betrieb dauert der Abruf etwas; ohne Laufzeit wäre er vor dem Ende des Setups fertig.
        time.sleep(0.05)
        return list(jobs)

    def ack(_self: Any, job_id: str, *_args: Any) -> bool:
        jobs[:] = [job for job in jobs if job["id"] != job_id]
        return True

    with (
        patch(f"{_CLIENT}.get_selection_jobs", fetch), patch(f"{_CLIENT}.ack_selection_job", ack),
        patch(f"{_CLIENT}.post_catalog", lambda *_args, **_kwargs: None),
    ):
        assert await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done(wait_background_tasks=True)
        await hass.async_block_till_done(wait_background_tasks=True)
        assert registry.async_get(entity_id).labels

        jobs.append(_job("job-remove", entity_id, "remove"))
        mock_client.get_notices.return_value = {**notices, "selection_rev": 2}
        await entry.runtime_data.notices_coordinator.async_refresh()
        await hass.async_block_till_done(wait_background_tasks=True)
        assert not registry.async_get(entity_id).labels
        async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=10))
        await hass.async_block_till_done(wait_background_tasks=True)
        ledger = await selection_store(hass, entry).async_load()
    assert [item["action"] for item in ledger["log"]] == ["remove", "add"]
