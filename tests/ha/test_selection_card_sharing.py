"""Der Auswahl-Assistent schreibt Optionen und darf die Freigabe der Karte dabei nicht zurückdrehen."""

from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.zeitarchiv.const import (
    CONF_CARD_SHARED_CHARTS,
    CONF_CARD_SHARED_TABLES,
    CONF_DECIMAL_PLACES,
    CONF_ENTITIES,
    CONF_EXCLUDE_ENTITIES,
)
from custom_components.zeitarchiv.selection_sync import SelectionManager


async def test_a_sharing_changed_while_the_jobs_run_is_not_turned_back(
    hass: HomeAssistant, loaded_entry: MockConfigEntry
) -> None:
    hass.config_entries.async_update_entry(
        loaded_entry, options={**loaded_entry.options, CONF_CARD_SHARED_CHARTS: [7], CONF_CARD_SHARED_TABLES: [3]}
    )
    await hass.async_block_till_done()
    client = MagicMock()
    client.get_selection_jobs.return_value = [{"id": "job"}]
    manager = SelectionManager(hass, loaded_entry, client, lambda _state: True)
    await manager.async_setup()
    # Die Optionen, die der Assistent am Anfang kopiert (mit der damaligen Freigabe).
    outcome = SimpleNamespace(
        acks=[{"job": 1}], label_targets=[], include_targets=[], added_patterns=[],
        options={**loaded_entry.options, CONF_ENTITIES: ["sensor.neu"]}, options_changed=True,
    )
    calls = {"flush": 0}

    async def flush() -> None:
        calls["flush"] += 1
        if calls["flush"] == 2:
            # Ein Administrator entzieht die Freigabe, während der Assistent noch auf das Netz wartet.
            hass.config_entries.async_update_entry(
                loaded_entry, options={**loaded_entry.options, CONF_CARD_SHARED_CHARTS: [], CONF_CARD_SHARED_TABLES: [3, 4]}
            )

    with (
        patch("custom_components.zeitarchiv.selection_sync.apply_jobs", return_value=outcome),
        patch.object(manager, "_async_flush_acks", side_effect=flush),
    ):
        await manager._async_run("rev")
    await hass.async_block_till_done()
    assert loaded_entry.options[CONF_ENTITIES] == ["sensor.neu"]
    assert loaded_entry.options[CONF_CARD_SHARED_CHARTS] == []
    assert loaded_entry.options[CONF_CARD_SHARED_TABLES] == [3, 4]


async def test_changes_saved_while_the_jobs_run_survive(hass: HomeAssistant, loaded_entry: MockConfigEntry) -> None:
    """Zwischen dem Anwenden und dem Schreiben der Optionen liegt das Speichern des Ledgers. Was in der
    Zwischenzeit im Options-Flow gespeichert wird, darf der Auftrag nicht zurückdrehen. Die Quittung geht erst
    hinaus, wenn die Optionen geschrieben sind."""
    hass.config_entries.async_update_entry(loaded_entry, options={CONF_ENTITIES: ["sensor.alt", "sensor.weg"]})
    await hass.async_block_till_done()
    hass.states.async_set("sensor.neu", "1")
    client = MagicMock()
    client.get_selection_jobs.return_value = [
        {"id": "job1", "action": "add", "source": "assistant", "mode": "ids", "entity_ids": ["sensor.neu"]},
        {"id": "job2", "action": "remove", "source": "assistant", "entity_ids": ["sensor.weg"]},
    ]
    manager = SelectionManager(hass, loaded_entry, client, lambda _state: True)
    await manager.async_setup()
    save = manager._store.async_save
    options_at_ack: list[list[str]] = []
    client.ack_selection_job.side_effect = lambda *_args: options_at_ack.append(list(loaded_entry.options[CONF_ENTITIES]))

    async def save_while_the_user_saves(data) -> None:
        if CONF_EXCLUDE_ENTITIES not in loaded_entry.options:
            hass.config_entries.async_update_entry(loaded_entry, options={
                **loaded_entry.options, CONF_EXCLUDE_ENTITIES: ["sensor.privat"], CONF_DECIMAL_PLACES: 1,
            })
        await save(data)

    with patch.object(manager._store, "async_save", side_effect=save_while_the_user_saves):
        await manager._async_run(1)
    await hass.async_block_till_done()

    assert loaded_entry.options[CONF_ENTITIES] == ["sensor.alt", "sensor.neu"]
    assert loaded_entry.options[CONF_EXCLUDE_ENTITIES] == ["sensor.privat"]
    assert loaded_entry.options[CONF_DECIMAL_PLACES] == 1
    assert options_at_ack and all(seen == ["sensor.alt", "sensor.neu"] for seen in options_at_ack)
