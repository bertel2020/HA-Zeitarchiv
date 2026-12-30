"""Tests für custom_components/zeitarchiv/queue_writer.py — reine Python-Asserts, kein Framework.

Läuft gegen einen Fake-Client, damit kein echtes Add-on/HTTP nötig ist. Für
Retry-Tests werden Wartezeiten von null beziehungsweise wenigen Millisekunden
injiziert; die produktiven Intervalle bleiben davon unberührt.
"""

from __future__ import annotations

import logging
import threading
import time
from unittest.mock import patch

import pytest

import _pkg  # noqa: F401  (registriert die Namespace-Pakete als Seiteneffekt)
from custom_components.zeitarchiv.api import (
    ZeitarchivAuthError,
    ZeitarchivClient,
    ZeitarchivRejectedError,
)
from custom_components.zeitarchiv.queue_writer import ZeitarchivQueueWriter


class FakeClient:
    """Zeichnet alle write_batch-Aufrufe auf; kann die ersten N Aufrufe fehlschlagen lassen."""

    def __init__(self, fail_first: int = 0, always_fail: bool = False) -> None:
        self.calls: list[list[dict]] = []
        self._fail_first = fail_first
        self._always_fail = always_fail
        self._lock = threading.Lock()
        self.event = threading.Event()

    def write_batch(self, events: list[dict]) -> None:
        with self._lock:
            attempt_no = len(self.calls) + 1
            self.calls.append(list(events))
        if self._always_fail or attempt_no <= self._fail_first:
            raise RuntimeError("simulierter Fehler")
        self.event.set()


class AuthFailingClient:
    """Lehnt jeden write_batch-Aufruf mit ZeitarchivAuthError ab (falscher/gelöschter Token)."""

    def __init__(self) -> None:
        self.calls: list[list[dict]] = []

    def write_batch(self, events: list[dict]) -> None:
        self.calls.append(list(events))
        raise ZeitarchivAuthError("Token abgelehnt")


class DemoModeAuthFailingClient:
    """Lehnt write_batch() die ersten N Male mit ZeitarchivAuthError(demo_mode=True)
    ab (Ziel im Demo-Modus), danach gelingt es wie nach dem Zurückschalten auf
    Produktiv. test_connection() (die Probe aus _probe_demo_mode()) bestätigt
    währenddessen dasselbe demo_mode=True."""

    def __init__(self, fail_first: int) -> None:
        self.calls: list[list[dict]] = []
        self.probe_calls = 0
        self._fail_first = fail_first

    def write_batch(self, events: list[dict]) -> None:
        self.calls.append(list(events))
        if len(self.calls) <= self._fail_first:
            raise ZeitarchivAuthError("Token abgelehnt", demo_mode=True)

    def test_connection(self) -> None:
        self.probe_calls += 1
        raise ZeitarchivAuthError("Token abgelehnt", demo_mode=True)


class NonDemoAuthFailingClient:
    """Lehnt write_batch() dauerhaft ab; test_connection() bestätigt aktiv
    demo_mode=False — ein echtes Tokenproblem, kein Demo-Modus-Fall."""

    def __init__(self) -> None:
        self.calls: list[list[dict]] = []
        self.probe_calls = 0

    def write_batch(self, events: list[dict]) -> None:
        self.calls.append(list(events))
        raise ZeitarchivAuthError("Token abgelehnt")

    def test_connection(self) -> None:
        self.probe_calls += 1
        raise ZeitarchivAuthError("Token abgelehnt", demo_mode=False)


def _wait(event: threading.Event, timeout: float = 2.0) -> None:
    assert event.wait(timeout), "Timeout beim Warten auf den Queue-Writer"


def test_flushes_when_batch_size_reached() -> None:
    client = FakeClient()
    writer = ZeitarchivQueueWriter(client, batch_size=3, batch_timeout=10)
    writer.start()
    try:
        for i in range(3):
            writer.enqueue({"entity_id": f"sensor.x{i}"})
        _wait(client.event)
        assert len(client.calls) == 1
        assert len(client.calls[0]) == 3
    finally:
        writer.stop()


def test_flushes_on_timeout_even_if_batch_not_full() -> None:
    client = FakeClient()
    writer = ZeitarchivQueueWriter(client, batch_size=100, batch_timeout=0.05)
    writer.start()
    try:
        writer.enqueue({"entity_id": "sensor.a"})
        writer.enqueue({"entity_id": "sensor.b"})
        _wait(client.event)
        assert len(client.calls) == 1
        assert len(client.calls[0]) == 2
    finally:
        writer.stop()


def test_retries_then_succeeds() -> None:
    client = FakeClient(fail_first=2)
    writer = ZeitarchivQueueWriter(
        client, batch_size=1, batch_timeout=10, retry_delays=(0, 0, 0)
    )
    writer.start()
    try:
        writer.enqueue({"entity_id": "sensor.a"})
        _wait(client.event)
        assert len(client.calls) == 3  # 1 Erstversuch + 2 Retries bis Erfolg
        assert all(call == [{"entity_id": "sensor.a"}] for call in client.calls)
    finally:
        writer.stop()


def test_outage_is_logged_once_and_recovery_once(caplog) -> None:
    """Quality Scale log-when-unavailable: ein Ausfall über viele Versuche
    ergibt genau eine Warnung, die Wiederherstellung genau eine Info —
    früher kam bei längeren Ausfällen jeder zehnte Versuch erneut ins Log."""
    client = FakeClient(fail_first=25)
    writer = ZeitarchivQueueWriter(
        client, batch_size=1, batch_timeout=10, retry_delays=(0,)
    )
    caplog.set_level(logging.DEBUG, logger="custom_components.zeitarchiv.queue_writer")
    writer.start()
    try:
        writer.enqueue({"entity_id": "sensor.a"})
        _wait(client.event)
        client.event.clear()
        writer.enqueue({"entity_id": "sensor.b"})
        _wait(client.event)
    finally:
        writer.stop()

    records = [
        record
        for record in caplog.records
        if record.name == "custom_components.zeitarchiv.queue_writer"
    ]
    warnings = [r for r in records if r.levelno == logging.WARNING]
    infos = [r for r in records if r.levelno == logging.INFO]
    assert len(warnings) == 1
    assert "nicht erreichbar" in warnings[0].getMessage()
    assert len(infos) == 1
    assert "wieder erreichbar" in infos[0].getMessage()
    assert len([r for r in records if r.levelno == logging.DEBUG]) == 24


def test_keeps_batch_until_service_recovers() -> None:
    client = FakeClient(fail_first=5)
    writer = ZeitarchivQueueWriter(
        client, batch_size=1, batch_timeout=10, retry_delays=(0,)
    )
    writer.start()
    try:
        writer.enqueue({"entity_id": "sensor.a"})
        _wait(client.event)
        assert len(client.calls) == 6
        assert writer.sent_count == 1
    finally:
        writer.stop()


def test_exposes_stats_for_diagnostics() -> None:
    """Gegenstück zu diagnostics.py — sent_count/queue_size/last_success_ts/
    last_error müssen den tatsächlichen Verlauf widerspiegeln, sonst zeigt
    der Diagnose-Download in HA falsche Werte an."""
    client = FakeClient(fail_first=1)
    writer = ZeitarchivQueueWriter(
        client, batch_size=2, batch_timeout=10, retry_delays=(0, 0)
    )
    assert writer.sent_count == 0
    assert writer.last_success_ts is None
    assert writer.last_error is None
    writer.start()
    try:
        writer.enqueue({"entity_id": "sensor.a"})
        writer.enqueue({"entity_id": "sensor.b"})
        _wait(client.event)
        assert writer.sent_count == 2
        assert writer.last_success_ts is not None
        assert writer.last_error is None  # Erfolg löscht den inzwischen veralteten Fehler
        assert writer.queue_size == 0
    finally:
        writer.stop()


def test_auth_error_retries_and_calls_callback_once_per_batch() -> None:
    """Ein abgelehnter Token löst Reauth aus, der Batch bleibt aber erhalten."""
    client = AuthFailingClient()
    auth_failures = []
    writer = ZeitarchivQueueWriter(
        client,
        batch_size=1,
        batch_timeout=10,
        retry_delays=(0.01,),
        on_auth_failed=lambda: auth_failures.append(1),
    )
    writer.start()
    try:
        writer.enqueue({"entity_id": "sensor.a"})
        deadline = time.monotonic() + 2.0
        while not auth_failures and time.monotonic() < deadline:
            time.sleep(0.01)
        deadline = time.monotonic() + 2.0
        while len(client.calls) < 2 and time.monotonic() < deadline:
            time.sleep(0.01)
        assert len(client.calls) >= 2
        assert len(auth_failures) == 1
    finally:
        writer.stop()


def test_demo_mode_auth_error_pauses_without_reauth_and_resolves_on_recovery() -> None:
    """DEMO_MODUS_REAUTH_PLAN.md: ein abgelehnter Token löst erst
    _probe_demo_mode() aus (test_connection() bestätigt demo_mode=True) —
    dann KEIN Reauth, sondern on_demo_mode_detected(); sobald ein Batch
    wieder gelingt (Ziel zurück auf Produktiv), feuert on_demo_mode_resolved()."""
    client = DemoModeAuthFailingClient(fail_first=3)
    detected: list[int] = []
    resolved: list[int] = []
    auth_failures: list[int] = []
    writer = ZeitarchivQueueWriter(
        client,
        batch_size=1,
        batch_timeout=10,
        retry_delays=(0.01,),
        on_auth_failed=lambda: auth_failures.append(1),
        on_demo_mode_detected=lambda: detected.append(1),
        on_demo_mode_resolved=lambda: resolved.append(1),
    )
    writer.start()
    try:
        writer.enqueue({"entity_id": "sensor.a"})
        deadline = time.monotonic() + 2.0
        while len(client.calls) < 4 and time.monotonic() < deadline:
            time.sleep(0.01)
        assert len(client.calls) == 4  # 3 im Demo-Modus fehlgeschlagen, 4. gelingt
        assert client.probe_calls == 1  # nur einmal geprüft, nicht bei jedem Retry
        assert detected == [1]
        assert resolved == [1]
        assert auth_failures == []  # kein Reauth ausgelöst
    finally:
        writer.stop()


def test_on_batch_sent_fires_with_the_successfully_written_batch() -> None:
    """Grundlage des persistierten Wasserstands in __init__.py — muss den
    kompletten Batch bekommen (entity_id/ts je Event), nicht nur ein Signal,
    damit der Aufrufer weiß, WELCHE Entitäten bis zu welchem Zeitstempel
    bestätigt sind."""
    client = FakeClient()
    sent_batches: list[list[dict]] = []
    writer = ZeitarchivQueueWriter(
        client,
        batch_size=2,
        batch_timeout=10,
        on_batch_sent=lambda batch: sent_batches.append(batch),
    )
    writer.start()
    try:
        writer.enqueue({"entity_id": "sensor.a", "ts": 1.0})
        writer.enqueue({"entity_id": "sensor.b", "ts": 2.0})
        _wait(client.event)
        assert len(sent_batches) == 1
        assert sent_batches[0] == [
            {"entity_id": "sensor.a", "ts": 1.0},
            {"entity_id": "sensor.b", "ts": 2.0},
        ]
    finally:
        writer.stop()


def test_on_batch_sent_does_not_fire_while_retries_are_still_failing() -> None:
    client = FakeClient(fail_first=2)
    sent_batches: list[list[dict]] = []
    # Auf den Callback selbst warten, nicht auf client.event: das setzt der
    # Fake schon innerhalb von write_batch(), on_batch_sent läuft erst danach.
    sent = threading.Event()

    def _on_batch_sent(batch: list[dict]) -> None:
        sent_batches.append(batch)
        sent.set()

    writer = ZeitarchivQueueWriter(
        client,
        batch_size=1,
        batch_timeout=10,
        retry_delays=(0.01,),
        on_batch_sent=_on_batch_sent,
    )
    writer.start()
    try:
        writer.enqueue({"entity_id": "sensor.a", "ts": 1.0})
        _wait(sent)
        assert len(client.calls) == 3  # 2 fehlgeschlagen, 3. gelingt
        assert len(sent_batches) == 1  # erst beim tatsächlichen Erfolg
    finally:
        writer.stop()


def test_auth_error_with_confirmed_non_demo_mode_still_triggers_reauth() -> None:
    """Regressionsschutz für den sicheren Rückfall: bestätigt die Probe
    aktiv "kein Demo-Modus" (demo_mode=False), läuft weiterhin der normale
    Reauth-Pfad, nicht die Demo-Pause."""
    client = NonDemoAuthFailingClient()
    auth_failures: list[int] = []
    detected: list[int] = []
    writer = ZeitarchivQueueWriter(
        client,
        batch_size=1,
        batch_timeout=10,
        retry_delays=(0.01,),
        on_auth_failed=lambda: auth_failures.append(1),
        on_demo_mode_detected=lambda: detected.append(1),
    )
    writer.start()
    try:
        writer.enqueue({"entity_id": "sensor.a"})
        deadline = time.monotonic() + 2.0
        while not auth_failures and time.monotonic() < deadline:
            time.sleep(0.01)
        assert auth_failures == [1]
        assert detected == []
        assert client.probe_calls == 1
    finally:
        writer.stop()


def test_drops_events_when_queue_is_full() -> None:
    client = FakeClient(always_fail=True)  # Worker läuft nicht mit, Queue bleibt voll
    writer = ZeitarchivQueueWriter(client, max_queue_size=2)
    # Thread absichtlich NICHT gestartet — die Queue soll deterministisch voll bleiben.
    writer.enqueue({"entity_id": "sensor.a"})
    writer.enqueue({"entity_id": "sensor.b"})
    writer.enqueue({"entity_id": "sensor.c"})  # verworfen, Queue ist voll
    assert writer.dropped_count == 1


def test_stop_flushes_partial_batch_when_service_is_reachable() -> None:
    client = FakeClient()
    writer = ZeitarchivQueueWriter(client, batch_size=100, batch_timeout=60)
    writer.start()
    writer.enqueue({"entity_id": "sensor.a"})
    assert writer.stop(timeout=2)
    assert client.calls == [[{"entity_id": "sensor.a"}]]


def test_stop_interrupts_long_retry_backoff() -> None:
    client = FakeClient(always_fail=True)
    writer = ZeitarchivQueueWriter(
        client, batch_size=1, batch_timeout=60, retry_delays=(60,)
    )
    writer.start()
    writer.enqueue({"entity_id": "sensor.a"})
    deadline = time.monotonic() + 2.0
    while not client.calls and time.monotonic() < deadline:
        time.sleep(0.01)
    assert client.calls
    started = time.monotonic()
    assert writer.stop(timeout=1, drain_timeout=0)
    assert time.monotonic() - started < 0.5


class RejectingClient:
    """Lehnt den ersten Batch inhaltlich ab (422), alle weiteren gelingen."""

    def __init__(self) -> None:
        self.calls: list[list[dict]] = []
        self.event = threading.Event()

    def write_batch(self, events: list[dict]) -> None:
        self.calls.append(list(events))
        if len(self.calls) == 1:
            raise ZeitarchivRejectedError("App lehnte den Batch mit Status 422 ab")
        self.event.set()


def test_rejected_batch_is_dropped_and_later_batches_still_flow() -> None:
    """Ein 422 darf die Queue nicht auf Dauer festhalten: der Batch wird
    genau einmal versucht, verworfen, und der nächste geht normal raus."""
    client = RejectingClient()
    sent_batches: list[list[dict]] = []
    writer = ZeitarchivQueueWriter(
        client,
        batch_size=1,
        batch_timeout=10,
        retry_delays=(60,),
        on_batch_sent=lambda batch: sent_batches.append(batch),
    )
    writer.start()
    try:
        writer.enqueue({"entity_id": "sensor.kaputt"})
        writer.enqueue({"entity_id": "sensor.gut"})
        _wait(client.event)
    finally:
        assert writer.stop(timeout=2)
    assert client.calls == [[{"entity_id": "sensor.kaputt"}], [{"entity_id": "sensor.gut"}]]
    assert writer.dropped_count == 1
    assert sent_batches == [[{"entity_id": "sensor.gut"}]]


class _WriteResp:
    def __init__(self, status_code: int) -> None:
        self.status_code = status_code
        self.text = "detail"


def _write_batch_error(status_code: int) -> type[Exception] | None:
    client = ZeitarchivClient("localhost", 8127, "token")
    with patch(
        "custom_components.zeitarchiv.api.requests.post",
        return_value=_WriteResp(status_code),
    ):
        try:
            client.write_batch([{"entity_id": "sensor.a"}])
        except Exception as err:  # noqa: BLE001
            return type(err)
    return None


def test_write_batch_marks_only_payload_errors_as_rejected() -> None:
    for status in (400, 413, 422):
        assert _write_batch_error(status) is ZeitarchivRejectedError, status
    # Wiederholbar: falsches Ziel, Timeout, Überlast, Serverfehler.
    for status in (404, 408, 429, 500, 503):
        error = _write_batch_error(status)
        assert error is not None and error is not ZeitarchivRejectedError, status
    assert _write_batch_error(401) is ZeitarchivAuthError
    assert _write_batch_error(200) is None


def _run_all() -> None:
    tests = [obj for name, obj in globals().items() if name.startswith("test_")]
    for test in tests:
        test()
        print(f"ok  {test.__name__}")
    print(f"\n{len(tests)} Tests bestanden.")


if __name__ == "__main__":
    _run_all()


# ---------------------------------------------------------------- drain_pending (Sichern beim Beenden)


def _events(count: int) -> list[dict]:
    return [{"entity_id": f"sensor.e{index}", "event_id": f"id{index}", "ts": float(index)} for index in range(count)]


def test_drain_pending_returns_what_was_never_confirmed_in_order() -> None:
    """Bei einer Störung der App bricht stop() nach der Drain-Phase ab. Offener Batch und Queue sind dann
    weder gesendet noch verworfen und kommen in der Reihenfolge der Entstehung zurück."""
    client = FakeClient(always_fail=True)
    writer = ZeitarchivQueueWriter(client, batch_size=2, batch_timeout=0.01, retry_delays=(0.01,))
    writer.start()
    events = _events(5)
    for event in events:
        writer.enqueue(event)
    deadline = time.monotonic() + 3
    while not client.calls and time.monotonic() < deadline:
        time.sleep(0.01)
    assert client.calls, "der Worker hätte schon einen Sendeversuch machen müssen"

    assert writer.stop(timeout=3, drain_timeout=0.05) is True
    assert writer.drain_pending() == events
    assert writer.drain_pending() == []  # nur einmal


def test_drain_pending_is_empty_after_a_clean_stop() -> None:
    client = FakeClient()
    writer = ZeitarchivQueueWriter(client, batch_size=100, batch_timeout=5.0)
    writer.start()
    for event in _events(3):
        writer.enqueue(event)
    assert writer.stop(timeout=3) is True
    assert [e["event_id"] for call in client.calls for e in call] == ["id0", "id1", "id2"]
    assert writer.drain_pending() == []


def test_drain_pending_leaves_the_data_to_a_running_worker() -> None:
    client = FakeClient(always_fail=True)
    writer = ZeitarchivQueueWriter(client, batch_size=1, batch_timeout=0.01, retry_delays=(0.05,))
    writer.start()
    try:
        writer.enqueue(_events(1)[0])
        time.sleep(0.1)
        assert writer.drain_pending() == []
    finally:
        writer.stop(timeout=3, drain_timeout=0.05)


def test_on_batch_sent_still_sees_the_whole_batch_after_the_writer_moved_on() -> None:
    """Der Worker führt den offenen Batch jetzt als Attribut; die Liste, die on_batch_sent bekam, darf er danach
    nicht mehr verändern (der Rückruf liest sie später im Event-Loop)."""
    seen: list[list[dict]] = []
    writer = ZeitarchivQueueWriter(FakeClient(), batch_size=2, batch_timeout=5.0, on_batch_sent=seen.append)
    writer.start()
    for event in _events(4):
        writer.enqueue(event)
    deadline = time.monotonic() + 3
    while writer.sent_count < 4 and time.monotonic() < deadline:
        time.sleep(0.01)
    assert writer.stop(timeout=3) is True
    assert [[e["event_id"] for e in batch] for batch in seen] == [["id0", "id1"], ["id2", "id3"]]


def test_a_batch_that_cannot_be_encoded_is_rejected_instead_of_retried() -> None:
    """Zweite Sicherung hinter build_event(): requests scheitert schon beim Kodieren, ein neuer Versuch hilft nie.
    Als Netzfehler behandelt, bliebe der Batch für immer vorn in der Warteschlange."""
    client = ZeitarchivClient("127.0.0.1", 9, "token")
    with pytest.raises(ZeitarchivRejectedError):
        client.write_batch([{"entity_id": "sensor.kaputt", "value": float("nan")}])


class HangingClient:
    """Eine App, die nicht antwortet: write_batch() steht, bis der Test es freigibt, und endet dann wie gewünscht."""

    def __init__(self, succeed: bool) -> None:
        self.started = threading.Event()
        self.release = threading.Event()
        self._succeed = succeed

    def write_batch(self, events: list[dict]) -> None:
        self.started.set()
        self.release.wait(5)
        if not self._succeed:
            raise RuntimeError("Zeitüberschreitung")


@pytest.mark.parametrize("succeed", [False, True])
def test_a_hanging_request_at_stop_loses_nothing(succeed: bool) -> None:
    """Endet der Worker nicht rechtzeitig (hängende Anfrage), muss der Aufrufer trotzdem alles sichern können:
    mit dem Prozess ginge es sonst verloren."""
    client = HangingClient(succeed)
    writer = ZeitarchivQueueWriter(client, batch_size=2, batch_timeout=0.01, retry_delays=(0.0,))
    writer.start()
    writer.enqueue({"n": 0})
    writer.enqueue({"n": 1})
    assert client.started.wait(2)
    for n in range(2, 5):
        writer.enqueue({"n": n})

    assert writer.stop(timeout=0.1, drain_timeout=0.02) is False
    assert [event["n"] for event in writer.drain_pending()] == [0, 1, 2, 3, 4]
    # Ein zweiter Aufruf (Stopp von Home Assistant nach gescheitertem Entladen) darf nicht weniger liefern.
    assert [event["n"] for event in writer.drain_pending()] == [0, 1, 2, 3, 4]

    client.release.set()
    assert writer.stop(timeout=2) is True
    # Wurde der offene Batch noch angenommen, fehlt nur er.
    assert [event["n"] for event in writer.drain_pending()] == ([2, 3, 4] if succeed else [0, 1, 2, 3, 4])
    assert writer.drain_pending() == []


# ---------------------------------------------------------------- Leerlauf


def test_an_idle_worker_sleeps_and_still_collects_a_batch() -> None:
    """Nach Ablauf der ersten Frist fragte der Worker die leere Queue rund 80-mal pro Sekunde ab, und das erste Event
    nach einer Pause ging allein hinaus."""
    client = FakeClient()
    writer = ZeitarchivQueueWriter(client, batch_timeout=0.15, retry_delays=(0,))
    calls = 0
    original = writer._queue.get

    def counting(*args, **kwargs):
        nonlocal calls
        calls += 1
        return original(*args, **kwargs)

    writer._queue.get = counting
    writer.start()
    try:
        time.sleep(0.5)
        assert calls <= 1
        for event in _events(3):
            writer.enqueue(event)
        _wait(client.event)
        assert [len(batch) for batch in client.calls] == [3]
    finally:
        assert writer.stop(timeout=2)


def test_writing_waits_longer_than_other_requests() -> None:
    """Nach einem Abbruch speichert die App trotzdem weiter; die Wiederholung belastet sie nur zusätzlich."""
    with patch("custom_components.zeitarchiv.api.requests.post") as post:
        post.return_value.status_code = 200
        ZeitarchivClient("app", 8127, "token").write_batch([{"event_id": "e1"}])
    assert post.call_args.kwargs["timeout"] == (10, 30)


def test_a_hanging_request_reports_nothing_after_stop() -> None:
    release, entered = threading.Event(), threading.Event()
    sent: list = []

    class Client:
        def write_batch(self, events) -> None:
            entered.set()
            release.wait(5)

    writer = ZeitarchivQueueWriter(Client(), batch_size=1, on_batch_sent=sent.append)
    writer.start()
    writer.enqueue({"event_id": "e1", "entity_id": "sensor.a", "value": 1.0})
    assert entered.wait(5)
    assert not writer.stop(timeout=0.2, drain_timeout=0.1)
    release.set()
    writer._thread.join(5)
    assert sent == []
