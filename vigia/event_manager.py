from datetime import datetime


class EventManager:
    """Tracks open/closed events and session state across a VIGIA inspection session."""

    def __init__(self, inspector_id: str | None = None):
        self.inspector_id = inspector_id
        self._counter = 0
        self.current_event_id: str | None = None
        self.events: dict[str, dict] = {}
        self.session_id = f"SESS-{datetime.now().strftime('%Y%m%d-%H%M')}"

    def _next_id(self) -> str:
        self._counter += 1
        return f"EVT-{datetime.now().strftime('%Y%m%d')}-{self._counter:04d}"

    def open_event(self) -> str:
        """Open a new event; returns the new event ID. No-ops if one is already open."""
        if self.current_event_id:
            return self.current_event_id
        event_id = self._next_id()
        self.events[event_id] = {
            "status": "open",
            "opened_at": datetime.now().isoformat(),
        }
        self.current_event_id = event_id
        return event_id

    def close_event(self) -> str | None:
        """Close the current open event; returns its ID or None if none was open."""
        if not self.current_event_id:
            return None
        self.events[self.current_event_id].update(
            status="closed",
            closed_at=datetime.now().isoformat(),
        )
        closed_id = self.current_event_id
        self.current_event_id = None
        return closed_id

    def cancel_event(self) -> None:
        """Discard the current open event without saving."""
        if self.current_event_id:
            self.events.pop(self.current_event_id, None)
            self.current_event_id = None

    def get_status(self) -> str:
        open_count = sum(1 for e in self.events.values() if e["status"] == "open")
        total = len(self.events)
        return (
            f"Sessão {self.session_id}: "
            f"{open_count} evento(s) aberto(s), {total} registrado(s) no total."
        )
