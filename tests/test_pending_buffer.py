"""Tests für custom_components/zeitarchiv/pending_buffer.py: Wann der Puffer auf die Platte kommt und wann er geht."""

from __future__ import annotations

import asyncio

import _pkg  # noqa: F401  (registriert die Namespace-Pakete als Seiteneffekt)
from custom_components.zeitarchiv.pending_buffer import (
    CHECK_SECONDS,
    SAVE_INTERVAL_SECONDS,
    PendingBuffer,
)
from custom_components.zeitarchiv.queue_writer import ZeitarchivQueueWriter


def _event(number: int) -> dict:
    return {"event_id": f"e{number}", "entity_id": "sensor.a", "value": float(number)}


class FakeStore:
    def __init__(self, data: list[dict] | None = None) -> None:
        self.data = data
        self.saves = 0

    async def async_load(self) -> list[dict] | None:
        return self.data

    async def async_save(self, data: list[dict]) -> None:
        self.data = list(data)
        self.saves += 1

    async def async_remove(self) -> None:
        self.data = None


class Setup:
    """Ein Writer ohne Thread: Was die App bestätigt, bestimmt der Test."""

    def __init__(self, saved: list[dict] | None = None) -> None:
        self.now = 1000.0
        self.store = FakeStore(saved)
        self.writer = ZeitarchivQueueWriter(client=None, max_queue_size=50)
        self.recorded = 0
        self.buffer = PendingBuffer(self.store, self.writer, "Test", on_saved=self._recorded, clock=lambda: self.now)

    async def _recorded(self) -> None:
        self.recorded += 1

    def confirm(self, count: int) -> None:
        for _ in range(count):
            self.writer._queue.get_nowait()
            self.writer._done_count += 1

    async def pass_time(self, seconds: float) -> None:
        for _ in range(int(seconds // CHECK_SECONDS)):
            self.now += CHECK_SECONDS
            await self.buffer.check()

    def ids(self) -> list[str]:
        return [event["event_id"] for event in self.store.data or []]


def test_nothing_is_written_while_the_app_answers() -> None:
    async def run() -> None:
        setup = Setup()
        for number in range(40):
            setup.writer.enqueue(_event(number))
            await setup.pass_time(CHECK_SECONDS)
            setup.confirm(1)
        assert setup.store.saves == 0

    asyncio.run(run())


def test_a_long_failure_is_saved_every_five_minutes_and_only_with_new_events() -> None:
    async def run() -> None:
        setup = Setup()
        setup.writer.enqueue(_event(1))
        await setup.pass_time(60)
        assert setup.store.saves == 0
        await setup.pass_time(30)
        assert (setup.store.saves, setup.ids(), setup.recorded) == (1, ["e1"], 1)

        await setup.pass_time(2 * SAVE_INTERVAL_SECONDS)
        assert setup.store.saves == 1  # nichts Neues
        setup.writer.enqueue(_event(2))
        await setup.pass_time(30)
        assert (setup.store.saves, setup.ids()) == (2, ["e1", "e2"])
        setup.writer.enqueue(_event(3))
        await setup.pass_time(SAVE_INTERVAL_SECONDS - 30)
        assert setup.store.saves == 2
        await setup.pass_time(30)
        assert (setup.store.saves, setup.ids()) == (3, ["e1", "e2", "e3"])

    asyncio.run(run())


def test_the_file_goes_once_its_events_have_arrived_even_if_newer_ones_wait() -> None:
    async def run() -> None:
        setup = Setup()
        setup.writer.enqueue(_event(1))
        setup.writer.enqueue(_event(2))
        await setup.pass_time(120)
        setup.writer.enqueue(_event(3))
        setup.confirm(1)
        await setup.pass_time(30)
        assert setup.ids() == ["e1", "e2"]
        setup.confirm(1)
        await setup.pass_time(30)
        assert setup.store.data is None

    asyncio.run(run())


def test_a_second_crash_before_the_app_answers_loses_nothing() -> None:
    async def run() -> None:
        setup = Setup([_event(1), {"event_id": "kaputt", "value": None}, _event(2)])
        await setup.buffer.restore()
        assert setup.writer.accepted_count == 2
        assert setup.ids() == ["e1", "kaputt", "e2"]
        await setup.pass_time(30)
        assert setup.store.data is not None
        setup.confirm(2)
        await setup.pass_time(30)
        assert setup.store.data is None

    asyncio.run(run())


def test_closing_twice_keeps_the_saved_rest() -> None:
    async def run() -> None:
        setup = Setup()
        setup.writer.enqueue(_event(1))
        await setup.pass_time(120)
        setup.writer.enqueue(_event(2))
        assert await setup.buffer.close() == 2
        assert await setup.buffer.close() == 0
        await setup.pass_time(600)
        assert setup.ids() == ["e1", "e2"]

    asyncio.run(run())


def test_closing_removes_a_file_whose_events_have_arrived() -> None:
    async def run() -> None:
        setup = Setup([_event(1)])
        await setup.buffer.restore()
        setup.confirm(1)
        assert await setup.buffer.close() == 0
        assert setup.store.data is None

    asyncio.run(run())


def test_the_open_batch_belongs_to_the_buffer() -> None:
    writer = ZeitarchivQueueWriter(client=None)
    for number in (1, 2, 3):
        writer.enqueue(_event(number))
    writer._batch = [writer._queue.get_nowait()]
    assert [event["event_id"] for event in writer.unsent_events()] == ["e1", "e2", "e3"]


def test_closing_twice_keeps_the_saved_file() -> None:
    """Die Marke einer früheren Zwischensicherung darf beim zweiten Aufruf nicht die neue Datei löschen."""

    async def run() -> None:
        setup = Setup()
        setup.writer.enqueue(_event(1))
        await setup.pass_time(120)
        assert setup.ids() == ["e1"]
        setup.confirm(1)
        setup.writer.enqueue(_event(2))
        assert await setup.buffer.close() == 1
        assert await setup.buffer.close() == 0
        assert setup.ids() == ["e2"]

    asyncio.run(run())
