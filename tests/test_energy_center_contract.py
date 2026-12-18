"""Was das Home Energy Center von dieser Integration nutzt, festgehalten.

Das Energy Center (eigene Integration, home_energy_center) erkennt Zeitarchiv selbst: Es nimmt aus jedem geladenen
Eintrag ``entry.runtime_data.client``, prüft an der Signatur, welche Abfragen und Parameter es gibt, ruft
``get_energy``/``get_energy_months`` positionsgleich auf und liest an den Fehlern ``status``, ``route_missing`` und den
Klassennamen ``ZeitarchivAuthError``. Für die Zählerauswahl liest es die Filter-Optionen der Einträge und setzt das
Label, das Zeitarchiv selbst anlegt. Bricht hier ein Test, bricht das Energy Center still: Es fällt dann ohne Fehler
auf die Statistik von Home Assistant zurück. Also nicht den Test anpassen, sondern das Energy Center mit ändern.
"""

from __future__ import annotations

import ast
import inspect
from unittest.mock import patch

import _pkg  # noqa: F401
import pytest
from _paths import ROOT

from custom_components.zeitarchiv import const
from custom_components.zeitarchiv.api import ZeitarchivApiError, ZeitarchivAuthError, ZeitarchivCardError, ZeitarchivClient
from custom_components.zeitarchiv.selection_ledger import LABEL_NAME

GET = "custom_components.zeitarchiv.api.requests.get"


class _Resp:
    def __init__(self, payload, status_code: int = 200) -> None:
        self._payload = payload
        self.status_code = status_code
        self.text = ""

    def json(self):
        if self._payload is None:
            raise ValueError
        return self._payload


def test_the_client_sits_in_runtime_data() -> None:
    tree = ast.parse((ROOT / "custom_components" / "zeitarchiv" / "data.py").read_text(encoding="utf-8"))
    runtime = next(n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == "ZeitarchivRuntimeData")
    fields = {n.target.id: ast.unparse(n.annotation) for n in runtime.body if isinstance(n, ast.AnnAssign)}
    assert fields.get("client") == "ZeitarchivClient"


def test_get_energy_keeps_its_order_and_keywords() -> None:
    params = list(inspect.signature(ZeitarchivClient.get_energy).parameters)
    # Das Energy Center ruft get_energy(ids, resolution, start, end[, tz]) und erkennt gaps und caller am Namen.
    assert params[:6] == ["self", "entity_ids", "resolution", "start", "end", "tz"]
    assert {"gaps", "caller"} <= set(params)


def test_get_energy_months_takes_the_year_first() -> None:
    params = list(inspect.signature(ZeitarchivClient.get_energy_months).parameters)
    assert params[:2] == ["self", "year"]
    assert "caller" in params


def test_errors_carry_what_the_energy_center_reads() -> None:
    client = ZeitarchivClient("h", 1, "t")
    for status in (400, 404, 409, 429, 500):
        with patch(GET, return_value=_Resp({"detail": "x"}, status)), pytest.raises(ZeitarchivCardError) as err:
            client.get_energy(["sensor.a"], "day", "2024-01-01", "2024-02-01")
        assert err.value.status == status
        assert err.value.route_missing is False
    with patch(GET, return_value=_Resp(None, 404)), pytest.raises(ZeitarchivCardError) as err:
        client.get_energy_months(2024)
    assert err.value.route_missing is True
    with patch(GET, return_value=_Resp(None, 401)), pytest.raises(ZeitarchivAuthError):
        client.get_energy_months(2024)
    # Es erkennt die Klasse am Namen, nicht per Import.
    assert ZeitarchivAuthError.__name__ == "ZeitarchivAuthError"
    assert issubclass(ZeitarchivCardError, ZeitarchivApiError)


def test_the_caller_goes_along_as_a_header() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET, return_value=_Resp({"entities": {}})) as get:
        client.get_energy(["sensor.a"], "day", "2024-01-01", "2024-02-01", caller="Home Energy Center 0.2.0")
    assert get.call_args.kwargs["headers"]["X-Zeitarchiv-Caller"] == "Home Energy Center 0.2.0"
    assert get.call_args.kwargs["headers"]["Authorization"] == "Bearer t"
    with patch(GET, return_value=_Resp({"months": []})) as get:
        client.get_energy_months(2024, caller="Home Energy Center 0.2.0")
    assert get.call_args.kwargs["headers"]["X-Zeitarchiv-Caller"] == "Home Energy Center 0.2.0"
    with patch(GET, return_value=_Resp({"months": []})) as get:
        client.get_energy_months(2024)
    assert "X-Zeitarchiv-Caller" not in get.call_args.kwargs["headers"]


def test_a_bad_caller_never_leaves_the_integration() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET) as get:
        for caller in ("", " x", "a\nb", "x" * 65, "ä", 3):
            with pytest.raises(ValueError):
                client.get_energy(["sensor.a"], "day", "2024-01-01", "2024-02-01", caller=caller)
            with pytest.raises(ValueError):
                client.get_energy_months(2024, caller=caller)
    assert not get.called


def test_filter_options_and_label_keep_their_names() -> None:
    # archive.py im Energy Center liest diese Schlüssel aus entry.options und vergleicht den Label-Namen ohne Groß- und
    # Kleinschreibung mit "zeitarchiv".
    assert (const.CONF_LABELS, const.CONF_ENTITIES, const.CONF_AREAS, const.CONF_DEVICES) == (
        "labels", "entities", "areas", "devices")
    assert (const.CONF_EXCLUDE_ENTITIES, const.CONF_ENTITY_PATTERNS, const.CONF_EXCLUDE_ENTITY_PATTERNS) == (
        "exclude_entities", "entity_patterns", "exclude_entity_patterns")
    assert LABEL_NAME.casefold() == "zeitarchiv"
