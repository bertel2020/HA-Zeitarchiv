"""Sichert noch nicht gesendete Events auf die Platte, damit auch ein Absturz sie nicht verliert.

Der Queue-Writer hält sie nur im Speicher. Beim Beenden werden sie gesichert (close()), nach einem Absturz oder
Stromausfall fehlte bisher aber alles, was die App noch nicht angenommen hatte. Solange die App antwortet, schreibt
dieses Modul nichts: Erst wenn Events länger als WAIT_SECONDS warten, und danach höchstens alle SAVE_INTERVAL_SECONDS.

Kein Import von homeassistant hier, wie in queue_writer.py."""

from __future__ import annotations

import asyncio
import logging
import time
from collections.abc import Awaitable, Callable
from typing import Any, Protocol

from .queue_writer import ZeitarchivQueueWriter

_LOGGER = logging.getLogger(__name__)

#: So oft wird nachgesehen (Sekunden). Das kostet nur zwei Zählervergleiche.
CHECK_SECONDS = 30
#: So lange müssen Events mindestens warten, bevor der Puffer auf die Platte kommt.
WAIT_SECONDS = 60
#: Mindestabstand zweier Sicherungen. Ein voller Puffer (5.000 Events) ist gut 1 MB groß; auf einer SD-Karte zählt das.
SAVE_INTERVAL_SECONDS = 300


class PendingStore(Protocol):
    """Was von homeassistant.helpers.storage.Store gebraucht wird."""

    async def async_load(self) -> list[dict[str, Any]] | None: ...
    async def async_save(self, data: list[dict[str, Any]]) -> None: ...
    async def async_remove(self) -> None: ...


class PendingBuffer:
    """Hält die Datei mit den nicht gesendeten Events aktuell.

    Die App dedupliziert über die event_id. Die Datei darf deshalb Events enthalten, die inzwischen angekommen sind,
    aber nie zu früh verschwinden."""

    def __init__(
        self,
        store: PendingStore,
        writer: ZeitarchivQueueWriter,
        name: str,
        *,
        on_saved: Callable[[], Awaitable[None]] | None = None,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._store = store
        self._writer = writer
        self._name = name
        self._on_saved = on_saved
        self._clock = clock
        self._lock = asyncio.Lock()
        self._closed = False
        # Stand von writer.accepted_count, bis zu dem die Datei reicht; None: Es gibt keine Datei.
        self._file_mark: int | None = None
        self._last_save: float | None = None
        # Seit _waiting_since wartet mindestens ein Event bis zu diesem Zählerstand.
        self._waiting_mark = 0
        self._waiting_since = 0.0

    async def restore(self) -> None:
        """Reiht die gesicherten Events wieder ein, vor allen neueren Zuständen.

        Die Datei bleibt, bis die App sie angenommen hat: Ist sie noch nicht erreichbar und stürzt Home Assistant
        erneut ab, wären sie sonst doch verloren."""
        pending = await self._store.async_load()
        if not pending:
            return
        # Ohne Messwert lehnt die App den ganzen Batch ab. So sieht ein bis 1.10.0 gesichertes NaN aus: .storage
        # schreibt dafür null.
        events = [
            event for event in pending
            if isinstance(event, dict) and (event.get("value") is not None or event.get("state") is not None)
        ]
        for event in events:
            self._writer.enqueue(event)
        self._file_mark = self._writer.accepted_count
        _LOGGER.info(
            "Zeitarchiv sendet %d noch nicht übertragene Events vom letzten Lauf nach · Ziel=%s", len(events), self._name,
        )

    async def check(self) -> None:
        """Regelmäßiger Aufruf: sichert einen wartenden Puffer und löscht eine Datei, deren Events angekommen sind."""
        async with self._lock:
            if self._closed:
                return
            now = self._clock()
            accepted, done = self._writer.accepted_count, self._writer.done_count
            if self._file_mark is not None and done >= self._file_mark:
                await self._store.async_remove()
                self._file_mark = None
            if done >= self._waiting_mark:
                # Alles von der letzten Prüfung ist erledigt; ab jetzt zählt die Wartezeit für das Übrige.
                self._waiting_mark, self._waiting_since = accepted, now
                return
            if (
                now - self._waiting_since < WAIT_SECONDS
                or accepted == self._file_mark
                or (self._last_save is not None and now - self._last_save < SAVE_INTERVAL_SECONDS)
            ):
                return
            await self._store.async_save(self._writer.unsent_events())
            self._file_mark, self._last_save = accepted, now
            if self._on_saved is not None:
                await self._on_saved()

    async def close(self) -> int:
        """Nach writer.stop(): sichert den Rest oder löscht die Datei, wenn alles angekommen ist. Mehrfach aufrufbar."""
        async with self._lock:
            self._closed = True
            pending = self._writer.drain_pending()
            if pending:
                await self._store.async_save(pending)
                # Die Datei reicht jetzt bis hier; mit der alten Marke löschte ein zweiter Aufruf sie wieder.
                self._file_mark = self._writer.accepted_count
            elif self._file_mark is not None and self._writer.done_count >= self._file_mark:
                await self._store.async_remove()
                self._file_mark = None
            return len(pending)
