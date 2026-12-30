"""Hintergrund-Thread für Queue/Batch/Retry — Vorbild: die HA-Core-InfluxDB-Integration.

Bewusst ein eigener threading.Thread mit eigener queue.Queue, nicht ein
hass.async_add_executor_job pro Event: das Sammeln zu Batches und das
Backoff-Warten sollen den Event-Loop nie blockieren, und ein einzelner
lang laufender Worker ist einfacher korrekt zu halten als viele parallele
Executor-Jobs, die sich beim Senden überholen könnten.

Kein Import von homeassistant hier, damit sich Batching/Backoff/Drop-Verhalten
ohne laufende HA-Instanz testen lassen (siehe tests/test_queue_writer.py).
"""

from __future__ import annotations

import logging
import queue
import threading
import time
from typing import Any, Callable, Protocol

from .api import ZeitarchivAuthError, ZeitarchivRejectedError
from .const import BATCH_SIZE, BATCH_TIMEOUT, MAX_QUEUE_SIZE, RETRY_DELAYS

_LOGGER = logging.getLogger(__name__)

# Sentinel, um einen auf queue.get() wartenden Worker beim Herunterfahren zu wecken.
_STOP = object()


class WriteClient(Protocol):
    """Alles, was der Queue-Writer vom HTTP-Client braucht — für Fakes in Tests.

    test_connection() ist optional (siehe _probe_demo_mode()): ein Fake ohne
    diese Methode lässt die Demo-Modus-Erkennung einfach leer laufen (None),
    kein Fehlschlag — bestehende Tests brauchen dafür keine Anpassung."""

    def write_batch(self, events: list[dict[str, Any]]) -> None: ...
    def test_connection(self) -> None: ...


class ZeitarchivQueueWriter:
    """Sammelt Events und schickt sie gebündelt über einen Hintergrund-Thread."""

    def __init__(
        self,
        client: WriteClient,
        *,
        max_queue_size: int = MAX_QUEUE_SIZE,
        batch_size: int = BATCH_SIZE,
        batch_timeout: float = BATCH_TIMEOUT,
        retry_delays: tuple[float, ...] = RETRY_DELAYS,
        on_auth_failed: Callable[[], None] | None = None,
        on_demo_mode_detected: Callable[[], None] | None = None,
        on_demo_mode_resolved: Callable[[], None] | None = None,
        on_batch_sent: Callable[[list[dict[str, Any]]], None] | None = None,
    ) -> None:
        self._client = client
        self._batch_size = batch_size
        self._batch_timeout = batch_timeout
        self._retry_delays = retry_delays or (60.0,)
        # Callback statt eines homeassistant-Imports hier (siehe Modul-Docstring)
        # — __init__.py verdrahtet ihn mit entry.async_start_reauth, damit ein
        # von der App neu gesetzter/gelöschter Token (siehe Zeitarchiv-GUI,
        # Bereich "Verbindung") als normaler HA-Reauth-Hinweis auftaucht statt
        # nur endlos leise Batches im Log zu verlieren.
        self._on_auth_failed = on_auth_failed
        # DEMO_MODUS_REAUTH_PLAN.md: bevor ein abgelehnter Token einen Reauth
        # auslöst, prüft _probe_demo_mode() erst, ob die Ablehnung daran
        # liegt, dass das Ziel gerade im Demo-Modus läuft — dann kein Reauth,
        # sondern dieser Callback (ruhige Pause statt Tokenwechsel-Aufforderung).
        # on_demo_mode_resolved ist das Gegenstück, sobald ein Batch wieder
        # gelingt, siehe _flush().
        self._on_demo_mode_detected = on_demo_mode_detected
        self._on_demo_mode_resolved = on_demo_mode_resolved
        # Grundlage für den persistierten "zuletzt gesendet"-Wasserstand in
        # __init__.py: ohne den wiederholt der Initial-Snapshot beim nächsten
        # Neuladen (Options-Flow-Änderung, nicht nur ein HA-Neustart) Werte,
        # die serverseitig längst bekannt sind — bei genügend Entitäten ein
        # Duplikat-Sturm im Batch (siehe App-seitiger Fund dazu: ein einzelner
        # 100-Duplikate-Batch hielt dort den Index-Lock so dicht besetzt, dass
        # parallele Anfragen mit 503 scheiterten). Callback statt eines
        # homeassistant-Imports hier, siehe Modul-Docstring.
        self._on_batch_sent = on_batch_sent
        self._demo_mode_paused = False
        # Nach stop() ohne Erfolg: Der Worker läuft noch aus, meldet aber nichts mehr.
        self._detached = False
        self._queue: queue.Queue = queue.Queue(maxsize=max_queue_size)
        # Der Batch, den der Worker gerade sammelt oder sendet. Als Attribut statt als lokale Variable von _run(),
        # damit drain_pending() nach einem Abbruch sieht, was noch nicht bestätigt ist.
        self._batch: list[dict[str, Any]] = []
        # Von drain_pending() aus der Queue geholt, während der Worker noch in einer Anfrage stand.
        self._held: list[dict[str, Any]] = []
        self._thread: threading.Thread | None = None
        self._shutdown_event = threading.Event()
        self._abort_event = threading.Event()
        self._accepting = False
        self._dropped_count = 0
        # Je Event genau einmal: angenommen (in der Queue) und erledigt (bestätigt oder endgültig abgelehnt). Die
        # Reihenfolge bleibt erhalten, also ist ein Event erledigt, sobald done_count seinen Stand erreicht.
        self._accepted_count = 0
        self._done_count = 0
        # Für diagnostics.py — reine Beobachtungswerte, keine Steuerlogik
        # (deshalb einfache Attribute statt z. B. einer Lock-geschützten
        # Struktur; ein gelegentlich leicht veraltet gelesener Wert ist für
        # eine Diagnose-Momentaufnahme unkritisch).
        self._sent_count = 0
        self._last_success_ts: float | None = None
        self._last_error: str | None = None
        # Über Batches hinweg, nicht je Batch: ein App-Ausfall wird genau
        # einmal als Warnung gemeldet und genau einmal als behoben, statt das
        # Log bei längeren Ausfällen periodisch zu füllen.
        self._unavailable_logged = False

    def start(self) -> None:
        if self._thread is not None and self._thread.is_alive():
            return
        self._shutdown_event.clear()
        self._abort_event.clear()
        self._detached = False
        self._accepting = True
        self._thread = threading.Thread(
            target=self._run, name="zeitarchiv-queue-writer", daemon=True
        )
        self._thread.start()

    def stop(self, timeout: float = 15.0, drain_timeout: float = 2.0) -> bool:
        """Leert nach Möglichkeit die Queue und beendet den Worker zeitlich begrenzt.

        Kein blockierendes ``queue.put``: auch eine volle Queue kann den Aufrufer
        nicht festhalten. Ist die App erreichbar, wird auch ein noch nicht voller
        Batch vor dem Stopp geschrieben. Bei einer Störung beendet ``abort_event``
        nach der kurzen Drain-Phase sofort jede Backoff-Wartezeit. Nur ein bereits
        laufender HTTP-Aufruf kann noch bis zu seinem Client-Timeout dauern.
        """
        self._accepting = False
        self._shutdown_event.set()
        try:
            self._queue.put_nowait(_STOP)
        except queue.Full:
            pass
        if self._thread is None:
            return True

        started = time.monotonic()
        self._thread.join(timeout=min(max(0.0, drain_timeout), timeout))
        if self._thread.is_alive():
            self._abort_event.set()
            try:
                self._queue.put_nowait(_STOP)
            except queue.Full:
                pass
            remaining = max(0.0, timeout - (time.monotonic() - started))
            self._thread.join(timeout=remaining)
        # Eine noch laufende Anfrage darf nach stop() nichts mehr auslösen: Der Eintrag ist dann entladen, ein
        # Reauth, eine Demo-Modus-Karte oder ein Wasserstand kämen für ihn zu spät.
        self._detached = self._thread.is_alive()
        return not self._detached

    def _notify(self, callback: Callable[..., None] | None, *args: Any) -> None:
        if callback is not None and not self._detached:
            callback(*args)

    def drain_pending(self) -> list[dict[str, Any]]:
        """Liefert alle Events, die weder bestätigt noch verworfen wurden (offener Batch, dann Queue).

        Für den Aufrufer, der sie beim Beenden sichern will, damit ein Neustart von Home Assistant oder ein
        Neuladen des Eintrags sie nicht verliert. Nur nach stop(): Solange der Worker normal läuft, gehören ihm
        die Daten, und die Liste bleibt leer.

        Hat stop() ihn nicht rechtzeitig beendet (eine Anfrage hängt), kommt trotzdem alles zurück, auch der
        offene Batch. Nimmt die App ihn doch noch an, schadet das zweite Senden nicht: sie dedupliziert über
        die event_id. Die Events bleiben dann hier, bis der Worker beendet ist, damit ein weiterer Aufruf nicht
        weniger liefert."""
        alive = self._thread is not None and self._thread.is_alive()
        if alive and not self._abort_event.is_set():
            return []
        while True:
            try:
                item = self._queue.get_nowait()
            except queue.Empty:
                break
            if item is not _STOP:
                self._held.append(item)
        pending = [*self._batch, *self._held]
        if not alive:
            self._batch = []
            self._held = []
        return pending

    def enqueue(self, event: dict[str, Any]) -> None:
        if not self._accepting and self._thread is not None:
            self._dropped_count += 1
            return
        try:
            self._queue.put_nowait(event)
            self._accepted_count += 1
        except queue.Full:
            self._dropped_count += 1
            if self._dropped_count == 1 or self._dropped_count % 100 == 0:
                _LOGGER.warning(
                    "Zeitarchiv-Warteschlange voll (%d Einträge) — Event für %s verworfen "
                    "(insgesamt %d verworfen)",
                    self._queue.maxsize,
                    event.get("entity_id", "?"),
                    self._dropped_count,
                )

    def unsent_events(self) -> list[dict[str, Any]]:
        """Kopie aller noch nicht bestätigten Events, während der Worker weiterläuft (für pending_buffer.py)."""
        with self._queue.mutex:
            waiting = [item for item in self._queue.queue if item is not _STOP]
        # Die Queue zuerst: Wandert dazwischen ein Event in den offenen Batch, steht es doppelt statt gar nicht darin.
        batch = list(self._batch)
        taken = {id(event) for event in batch}
        return [*batch, *(event for event in waiting if id(event) not in taken)]

    @property
    def accepted_count(self) -> int:
        """In die Queue aufgenommene Events seit Start dieses Writers."""
        return self._accepted_count

    @property
    def done_count(self) -> int:
        """Davon erledigt: von der App bestätigt oder endgültig abgelehnt."""
        return self._done_count

    @property
    def dropped_count(self) -> int:
        return self._dropped_count

    @property
    def sent_count(self) -> int:
        """Erfolgreich geschickte Events seit Start dieses Writers (kein
        persistenter Zähler über einen HA-Neustart hinweg)."""
        return self._sent_count

    @property
    def queue_size(self) -> int:
        return self._queue.qsize()

    @property
    def last_success_ts(self) -> float | None:
        return self._last_success_ts

    @property
    def last_error(self) -> str | None:
        return self._last_error

    def _run(self) -> None:
        # Die Frist läuft ab dem ersten Event eines Batches. Ohne offenen Batch wartet der Worker unbegrenzt: Das
        # nächste Event weckt ihn, beim Beenden _STOP (oder, bei voller Queue, eines der Events darin).
        deadline = 0.0
        while not self._abort_event.is_set():
            try:
                if self._batch:
                    item = self._queue.get(timeout=max(0.01, deadline - time.monotonic()))
                else:
                    item = self._queue.get()
            except queue.Empty:
                item = None

            if item is _STOP:
                item = None
            elif item is not None:
                if not self._batch:
                    deadline = time.monotonic() + self._batch_timeout
                self._batch.append(item)

            batch_full = len(self._batch) >= self._batch_size
            time_up = time.monotonic() >= deadline
            shutting_down = self._shutdown_event.is_set()
            if self._batch and (batch_full or time_up or shutting_down):
                if not self._flush(self._batch):
                    break
                self._done_count += len(self._batch)
                # Neue Liste statt clear(): on_batch_sent() hat die alte weitergereicht und liest sie später.
                self._batch = []

            if shutting_down and not self._batch and self._queue.empty():
                break

    def _probe_demo_mode(self) -> bool | None:
        """Best-effort-Zusatzprüfung bei einem gerade abgelehnten Token
        (DEMO_MODUS_REAUTH_PLAN.md): derselbe, jetzt ungültige Token
        verrät über /api/health trotzdem, ob das Ziel im Demo-Modus läuft
        (siehe api.py::_demo_mode_from_error_body — jeder andere Endpunkt
        verlangt denselben Token und ließe sich sonst nicht mehr befragen).
        Liefert None bei jeder Unklarheit (kein test_connection() auf dem
        Client, Probe wirft etwas anderes als ZeitarchivAuthError, oder die
        Probe gelingt unerwartet) — der Aufrufer behandelt None wie False:
        sicherer Rückfall auf den normalen Reauth-Pfad, nie umgekehrt."""
        probe = getattr(self._client, "test_connection", None)
        if probe is None:
            return None
        try:
            probe()
        except ZeitarchivAuthError as err:
            return err.demo_mode
        except Exception:  # noqa: BLE001 — die Probe darf den Flush nie stören
            return None
        return None  # Probe erfolgreich? Token war doch gültig — kein Demo-Signal ableitbar

    def _flush(self, batch: list[dict[str, Any]]) -> bool:
        """Wiederholt einen Batch bis zum Erfolg oder bis zum expliziten Stopp.

        Einzige Ausnahme: eine inhaltliche Ablehnung (ZeitarchivRejectedError).
        Der Batch wird dann verworfen und als erledigt behandelt — sonst hielte
        er die Queue auf Dauer fest, bis sie voll ist und jedes neue Event
        verloren geht. on_batch_sent bleibt dabei aus: der Wasserstand darf
        nur bestätigte Werte enthalten."""
        attempt = 0
        auth_notified = False
        while not self._abort_event.is_set():
            delay = 0.0 if attempt == 0 else self._retry_delays[min(attempt - 1, len(self._retry_delays) - 1)]
            if delay and self._abort_event.wait(delay):
                return False
            try:
                self._client.write_batch(batch)
                self._sent_count += len(batch)
                self._last_success_ts = time.time()
                self._last_error = None
                if self._unavailable_logged:
                    self._unavailable_logged = False
                    _LOGGER.info("Zeitarchiv-App wieder erreichbar, Übertragung läuft weiter")
                if self._demo_mode_paused:
                    self._demo_mode_paused = False
                    self._notify(self._on_demo_mode_resolved)
                self._notify(self._on_batch_sent, batch)
                return True
            except ZeitarchivRejectedError as err:
                self._last_error = str(err)
                self._dropped_count += len(batch)
                _LOGGER.error(
                    "Zeitarchiv hat einen Batch mit %d Events abgelehnt; er wird verworfen "
                    "(insgesamt %d verworfen): %s",
                    len(batch),
                    self._dropped_count,
                    err,
                )
                return True
            except ZeitarchivAuthError as err:
                self._last_error = str(err)
                if not auth_notified:
                    demo_mode = self._probe_demo_mode()
                    if demo_mode is True:
                        _LOGGER.info(
                            "Zeitarchiv-Ziel läuft im Demo-Modus; Batch mit %d Events bleibt "
                            "ausstehend, bis wieder produktiv geschaltet wird (kein Tokenproblem)",
                            len(batch),
                        )
                        self._demo_mode_paused = True
                        self._notify(self._on_demo_mode_detected)
                    else:
                        _LOGGER.warning(
                            "Zeitarchiv-Token abgelehnt; Batch mit %d Events bleibt bis zur Reauth ausstehend: %s",
                            len(batch),
                            err,
                        )
                        self._notify(self._on_auth_failed)
                auth_notified = True
            except Exception as err:  # noqa: BLE001 — jeder andere Client-Fehler ist hier retry-würdig
                self._last_error = str(err)
                if not self._unavailable_logged:
                    self._unavailable_logged = True
                    _LOGGER.warning(
                        "Zeitarchiv-App nicht erreichbar, Events werden gepuffert "
                        "und weiter übertragen, sobald sie wieder erreichbar ist: %s",
                        err,
                    )
                else:
                    _LOGGER.debug(
                        "Zeitarchiv-Batch (%d Events) erneut fehlgeschlagen (Versuch %d): %s",
                        len(batch),
                        attempt + 1,
                        err,
                    )
            attempt += 1
        return False
