"""ZeitarchivClient: Abrufe für die Lovelace-Karte."""

from __future__ import annotations

from unittest.mock import patch

import _pkg  # noqa: F401
import pytest

from custom_components.zeitarchiv.api import (
    ZeitarchivApiError,
    ZeitarchivAuthError,
    ZeitarchivCardError,
    ZeitarchivClient,
)


class _Resp:
    def __init__(self, payload, status_code: int = 200) -> None:
        self._payload = payload
        self.status_code = status_code
        self.text = ""

    def json(self):
        if self._payload is None:
            raise ValueError
        return self._payload


GET = "custom_components.zeitarchiv.api.requests.get"


def test_items_go_to_a_fixed_path() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET, return_value=_Resp({"items": []})) as get:
        assert client.get_card_items() == {"items": []}
    assert get.call_args.args[0] == "http://h:1/api/card/items"
    assert get.call_args.kwargs["headers"]["Authorization"] == "Bearer t"


def test_the_chart_id_travels_as_a_query_parameter_never_in_the_path() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET, return_value=_Resp({"spec_version": 1})) as get:
        client.get_card_chart(7)
        assert get.call_args.args[0] == "http://h:1/api/card/chart"
        assert get.call_args.kwargs["params"] == {"id": 7}
        client.get_card_chart("12", "2026-10-01")  # type: ignore[arg-type]
        assert get.call_args.args[0] == "http://h:1/api/card/chart"
        assert get.call_args.kwargs["params"] == {"id": 12, "at": "2026-10-01"}


def test_text_instead_of_a_number_is_never_sent() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET) as get, pytest.raises(ValueError):
        client.get_card_chart("7/../x")  # type: ignore[arg-type]
    get.assert_not_called()


def test_failures_are_told_apart() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET, return_value=_Resp({}, 401)), pytest.raises(ZeitarchivAuthError):
        client.get_card_items()
    for status in (400, 404, 413, 429):
        with patch(GET, return_value=_Resp({}, status)), pytest.raises(ZeitarchivCardError) as raised:
            client.get_card_chart(1)
        assert raised.value.status == status
        assert raised.value.route_missing is False
    # Ein Fehler der App ist ein eigener Fall, nicht "nicht erreichbar".
    for status in (500, 502, 503):
        with patch(GET, return_value=_Resp(None, status)), pytest.raises(ZeitarchivCardError) as raised:
            client.get_card_chart(1)
        assert raised.value.status == status
    # Eine 404 ohne JSON kommt von einer Route, die die App (oder ihr nginx) nicht kennt.
    with patch(GET, return_value=_Resp(None, 404)), pytest.raises(ZeitarchivCardError) as raised:
        client.get_card_chart(1)
    assert raised.value.route_missing is True
    for bad in (_Resp(None), _Resp([1])):
        with patch(GET, return_value=bad), pytest.raises(ZeitarchivApiError) as raised:
            client.get_card_chart(1)
        assert not isinstance(raised.value, ZeitarchivCardError)
    assert not issubclass(ZeitarchivCardError, ZeitarchivAuthError)


def test_a_series_is_asked_for_with_fixed_words_and_a_fixed_path() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET, return_value=_Resp({"spec_version": 1})) as get:
        client.get_card_series(["sensor.a", "sensor.b"], "7d", "percent", "2026-10-01")
        assert get.call_args.args[0] == "http://h:1/api/card/series"
        assert get.call_args.kwargs["params"] == {
            "entity_ids": "sensor.a,sensor.b", "period": "7d", "style": "percent", "at": "2026-10-01",
        }
        client.get_card_series(["sensor.a"])
        assert get.call_args.kwargs["params"] == {"entity_ids": "sensor.a", "period": "month", "style": "auto"}


@pytest.mark.parametrize(
    "arguments",
    [
        {"entity_ids": []},
        {"entity_ids": [f"sensor.x{n}" for n in range(11)]},
        {"entity_ids": ["sensor.a/../b"]},
        {"entity_ids": ["Sensor.A"]},
        {"entity_ids": ["sensor.a,sensor.b"]},
        {"entity_ids": ["sensor.a&x=1"]},
        {"entity_ids": [5]},
        {"entity_ids": ["sensor.a"], "period": "jahrzehnt"},
        {"entity_ids": ["sensor.a"], "style": "bunt"},
    ],
)
def test_a_series_never_sends_anything_but_ids_and_known_words(arguments: dict) -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET) as get, pytest.raises(ValueError):
        client.get_card_series(**arguments)
    get.assert_not_called()


def test_the_entity_list_goes_to_a_fixed_path_and_a_rejection_is_told_apart() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET, return_value=_Resp({"entities": []})) as get:
        assert client.get_card_entities() == {"entities": []}
    assert get.call_args.args[0] == "http://h:1/api/card/entities"
    with patch(GET, return_value=_Resp({}, 400)), pytest.raises(ZeitarchivCardError) as raised:
        client.get_card_series(["sensor.a"])
    assert raised.value.status == 400


def test_a_spark_goes_to_a_fixed_path_with_one_id_and_a_known_range() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET, return_value=_Resp({"points": []})) as get:
        client.get_card_spark("sensor.a", "7d")
        assert get.call_args.args[0] == "http://h:1/api/card/spark"
        assert get.call_args.kwargs["params"] == {"entity_id": "sensor.a", "range": "7d"}
        client.get_card_spark("sensor.a")
        assert get.call_args.kwargs["params"]["range"] == "24h"


@pytest.mark.parametrize("arguments", [
    {"entity_id": "sensor.a/../b"}, {"entity_id": "sensor.a,sensor.b"}, {"entity_id": "Sensor.A"}, {"entity_id": 5},
    {"entity_id": "sensor.a", "range_key": "1y"},
])
def test_a_spark_never_sends_anything_but_an_id_and_a_known_range(arguments: dict) -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET) as get, pytest.raises(ValueError):
        client.get_card_spark(**arguments)
    get.assert_not_called()


def test_the_width_goes_along_only_when_known_and_is_bounded() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET, return_value=_Resp({})) as get:
        client.get_card_chart(7, None, 600)
        assert get.call_args.kwargs["params"] == {"id": 7, "px": 600}
        client.get_card_chart(7, None, 99999)
        assert get.call_args.kwargs["params"]["px"] == 4000
        client.get_card_chart(7)
        assert "px" not in get.call_args.kwargs["params"]
        client.get_card_series(["sensor.a"], px=300)
        assert get.call_args.kwargs["params"]["px"] == 300


def test_a_table_goes_to_a_fixed_path_with_a_whole_number() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET, return_value=_Resp({"table": {}})) as get:
        client.get_card_table(4, "2026-10-01")
        assert get.call_args.args[0] == "http://h:1/api/card/table"
        assert get.call_args.kwargs["params"] == {"id": 4, "at": "2026-10-01"}
        client.get_card_table("5")  # type: ignore[arg-type]
        assert get.call_args.kwargs["params"] == {"id": 5}
    with patch(GET) as get, pytest.raises(ValueError):
        client.get_card_table("5/../x")  # type: ignore[arg-type]
    get.assert_not_called()


def test_a_chart_period_is_sent_only_when_known() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET, return_value=_Resp({})) as get:
        client.get_card_chart(7, None, 0, "30d")
        assert get.call_args.kwargs["params"] == {"id": 7, "period": "30d"}
        with pytest.raises(ValueError):
            client.get_card_chart(7, None, 0, "x/../y")


def test_elements_go_to_fixed_paths_with_a_key_and_known_words() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET, return_value=_Resp({"elements": []})) as get:
        client.get_card_elements()
        assert get.call_args.args[0] == "http://h:1/api/card/elements"
        client.get_card_element("energie.zeitraeume")
        assert get.call_args.args[0] == "http://h:1/api/card/element"
        assert get.call_args.kwargs["params"] == {"key": "energie.zeitraeume", "vorjahr": "true", "mode": "bis_jetzt"}
        client.get_card_element("energie.zeitraeume", ["monat", "jahr"], False, "komplett", "2026-11-01")
        assert get.call_args.kwargs["params"] == {
            "key": "energie.zeitraeume", "vorjahr": "false", "mode": "komplett", "columns": "monat,jahr", "at": "2026-11-01",
        }


@pytest.mark.parametrize(
    "arguments",
    [{"key": "../x"}, {"key": "a.b/c"}, {"key": "energie"}, {"key": "energie.zeitraeume", "columns": ["x"]},
     {"key": "energie.zeitraeume", "columns": "monat"}, {"key": "energie.zeitraeume", "mode": "y"},
     {"key": "energie.matrix", "role": "gas"}, {"key": "energie.matrix", "years": 99}, {"key": "energie.matrix", "years": True}, {"key": "wetter.zeitraeume", "group": "x"}, {"key": "wetter.monatsvergleich", "metric": "x"},
     {"key": "energie.anteile", "range_key": "decade"}, {"key": "energie.anteile", "offset": 1}, {"key": "energie.anteile", "offset": True},
     {"key": "energie.anteile", "offset": -5001}, {"key": "energie.anteile", "side": "x"},
     {"key": "energie.kennzahlen", "values": "erzeugung"}, {"key": "energie.kennzahlen", "values": ["A B"]}, {"key": "energie.kennzahlen", "values": ["a"] * 9},
     {"key": "energie.veraenderungen", "limit": 0}, {"key": "energie.veraenderungen", "limit": 21}, {"key": "energie.veraenderungen", "limit": True}],
)
def test_an_element_never_sends_anything_but_a_key_and_known_words(arguments: dict) -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET) as get, pytest.raises(ValueError):
        client.get_card_element(**arguments)
    get.assert_not_called()


def test_an_element_that_is_not_set_up_is_told_apart() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET, return_value=_Resp({"detail": "nein"}, 409)), pytest.raises(ZeitarchivCardError) as caught:
        client.get_card_element("energie.zeitraeume")
    assert caught.value.status == 409 and not caught.value.route_missing


def test_a_matrix_sends_its_role_and_years() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET, return_value=_Resp({})) as get:
        client.get_card_element("energie.matrix", role="netzbezug", years=0)
        assert get.call_args.kwargs["params"] == {"key": "energie.matrix", "vorjahr": "true", "mode": "bis_jetzt", "role": "netzbezug", "years": 0}


def test_a_weather_table_sends_its_group() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET, return_value=_Resp({})) as get:
        client.get_card_element("wetter.zeitraeume", ["heute"], group="wind")
        assert get.call_args.kwargs["params"] == {"key": "wetter.zeitraeume", "vorjahr": "true", "mode": "bis_jetzt", "columns": "heute", "group": "wind"}


def test_a_monthly_comparison_sends_its_metric() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET, return_value=_Resp({})) as get:
        client.get_card_element("wetter.monatsvergleich", metric="precip")
        assert get.call_args.kwargs["params"] == {"key": "wetter.monatsvergleich", "vorjahr": "true", "mode": "bis_jetzt", "metric": "precip"}


def test_a_period_element_sends_range_offset_and_side() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET, return_value=_Resp({})) as get:
        client.get_card_element("energie.anteile", range_key="year", offset=-1, side="versorgung")
        assert get.call_args.kwargs["params"] == {
            "key": "energie.anteile", "vorjahr": "true", "mode": "bis_jetzt", "range": "year", "offset": -1, "side": "versorgung",
        }
        client.get_card_element("energie.heatmap", offset=0)
        assert get.call_args.kwargs["params"]["offset"] == 0


def test_key_figures_send_their_values_and_the_sparkline_flag() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET, return_value=_Resp({})) as get:
        client.get_card_element("energie.kennzahlen", values=["erzeugung", "temperature:1"], sparkline=False)
        params = get.call_args.kwargs["params"]
        assert params["values"] == "erzeugung,temperature:1" and params["sparkline"] == "false"


def test_the_changes_send_their_number_of_rows() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET, return_value=_Resp({})) as get:
        client.get_card_element("energie.veraenderungen", mode="komplett", limit=5)
        params = get.call_args.kwargs["params"]
        assert params["limit"] == 5 and params["mode"] == "komplett"
        client.get_card_element("energie.veraenderungen")
        assert "limit" not in get.call_args.kwargs["params"]


def test_energy_months_ask_for_one_year_and_wait_longer() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET, return_value=_Resp({"months": []})) as get:
        assert client.get_energy_months(2024) == {"months": []}
    assert get.call_args.args[0] == "http://h:1/api/energy/months"
    assert get.call_args.kwargs["params"] == {"year": 2024}
    assert get.call_args.kwargs["timeout"] > 20


def test_an_app_without_energy_months_is_told_apart() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET, return_value=_Resp(None, 404)), pytest.raises(ZeitarchivCardError) as err:
        client.get_energy_months(2024)
    assert err.value.route_missing
    with patch(GET, return_value=_Resp({"detail": "x"}, 409)), pytest.raises(ZeitarchivCardError) as err:
        client.get_energy_months(2024)
    assert err.value.status == 409


def test_energy_asks_for_counters_in_one_resolution() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET, return_value=_Resp({"entities": {}})) as get:
        assert client.get_energy(["sensor.wallbox", "sensor.pv"], "month", "2024", "2025", "Europe/Berlin") == {"entities": {}}
    assert get.call_args.args[0] == "http://h:1/api/energy"
    assert get.call_args.kwargs["params"] == {
        "entity_id": ["sensor.wallbox", "sensor.pv"], "resolution": "month", "from": "2024", "to": "2025", "tz": "Europe/Berlin"}
    assert get.call_args.kwargs["timeout"] > 20
    with patch(GET, return_value=_Resp({"entities": {}})) as get:
        client.get_energy(["sensor.wallbox"], "hour", 1700000000, 1700003600)
    assert get.call_args.kwargs["params"] == {"entity_id": ["sensor.wallbox"], "resolution": "hour", "from": "1700000000", "to": "1700003600"}


def test_energy_leaves_out_the_gap_list_only_when_asked() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET, return_value=_Resp({"entities": {}})) as get:
        client.get_energy(["sensor.wallbox"], "day", "2024-01-01", "2024-02-01", gaps=True)
    assert "gaps" not in get.call_args.kwargs["params"]
    with patch(GET, return_value=_Resp({"entities": {}})) as get:
        client.get_energy(["sensor.wallbox"], "day", "2024-01-01", "2024-02-01", "Europe/Berlin", gaps=False)
    assert get.call_args.kwargs["params"] == {
        "entity_id": ["sensor.wallbox"], "resolution": "day", "from": "2024-01-01", "to": "2024-02-01",
        "tz": "Europe/Berlin", "gaps": "0"}


def test_energy_takes_only_valid_input() -> None:
    client = ZeitarchivClient("h", 1, "t")
    ok = (["sensor.a"], "day", "2024-01-01", "2024-02-01")
    bad_ids = ([], "sensor.a", ["wallbox"], ["Sensor.A"], ["sensor.a,sensor.b"], ["sensor.a/../x"], [None], ["sensor.a"] * 17)
    with patch(GET) as get:
        for ids in bad_ids:
            with pytest.raises(ValueError):
                client.get_energy(ids, *ok[1:])
        for resolution in ("", "week", None):
            with pytest.raises(ValueError):
                client.get_energy(ok[0], resolution, *ok[2:])
        for value in ("", "2024-1-1", "2024-01-01&x=1", "x", None, True, 1.5):
            with pytest.raises(ValueError):
                client.get_energy(ok[0], "day", value, "2024-02-01")
        with pytest.raises(ValueError):
            client.get_energy(*ok, tz="Europe/Berlin?x=1")
    assert not get.called


def test_an_app_without_energy_is_told_apart() -> None:
    client = ZeitarchivClient("h", 1, "t")
    with patch(GET, return_value=_Resp(None, 404)), pytest.raises(ZeitarchivCardError) as err:
        client.get_energy(["sensor.wallbox"], "month", "2024", "2025")
    assert err.value.route_missing
    with patch(GET, return_value=_Resp({"detail": "x"}, 429)), pytest.raises(ZeitarchivCardError) as err:
        client.get_energy(["sensor.wallbox"], "month", "2024", "2025")
    assert err.value.status == 429 and not err.value.route_missing
