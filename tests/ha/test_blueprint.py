"""Der mitgelieferte Blueprint "Backup hochladen": jedes Backup löst die eigene Aktion genau einmal aus."""

from __future__ import annotations

import shutil
from datetime import timedelta
from pathlib import Path

from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import async_mock_service

BLUEPRINT = Path(__file__).resolve().parents[2] / "blueprints" / "automation" / "zeitarchiv" / "backup_upload.yaml"
SENSOR = "sensor.zeitarchiv_letztes_backup"


async def test_each_backup_is_uploaded_exactly_once(hass: HomeAssistant, tmp_path: Path, freezer) -> None:
    target = tmp_path / "blueprints" / "automation" / "zeitarchiv"
    target.mkdir(parents=True)
    shutil.copy(BLUEPRINT, target / BLUEPRINT.name)
    hass.config.config_dir = str(tmp_path)
    uploads = async_mock_service(hass, "test", "upload")
    hass.states.async_set(SENSOR, "unknown")
    assert await async_setup_component(hass, "automation", {"automation": {"use_blueprint": {
        "path": "zeitarchiv/backup_upload.yaml",
        "input": {"backup_sensor": SENSOR, "upload_action": [{"action": "test.upload"}]},
    }}})
    await hass.async_block_till_done()

    async def report(state: str, **attributes: str) -> int:
        freezer.tick(timedelta(minutes=5))
        hass.states.async_set(SENSOR, state, attributes)
        await hass.async_block_till_done()
        return len(uploads)

    def finished_now() -> str:
        """Ein gerade fertig gewordenes Backup, so wie der Sensor es meldet (ganze Sekunden)."""
        return (dt_util.utcnow() + timedelta(minutes=4)).isoformat(timespec="seconds")

    first = finished_now()
    assert await report(first, external_status="pending") == 1
    assert await report(first, external_status="ok") == 1  # nur ein Attribut geändert
    assert await report("unavailable") == 1
    assert await report(first, external_status="ok") == 1  # dasselbe Backup nach einem Ausfall
    assert await report(finished_now()) == 2
    assert await report("unavailable") == 2
    assert await report(finished_now()) == 3  # neues Backup, das während des Ausfalls fertig wurde
