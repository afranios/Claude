"""Core VIGIA assistant — wraps the Claude API for the glasses inspection interface."""
import base64
from pathlib import Path
from typing import Optional

import anthropic

from .event_manager import EventManager
from .prompts import SYSTEM_PROMPT

MODEL = "claude-sonnet-4-6"

# Spec recommends 1024; increased to 2048 so JSON output fits alongside the voice reply.
MAX_TOKENS = 2048

# Sliding history window: keep last N messages to bound token growth.
MAX_HISTORY = 20

_OPEN_KEYWORDS = ("novo evento", "abre ocorrência", "abre evento", "iniciar registro", "registrar ocorrência")
_CLOSE_KEYWORDS = ("confirma", "salva", "fecha evento")
_CANCEL_KEYWORDS = ("cancela", "descarta")

_IMAGE_MEDIA_TYPES: dict[str, str] = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".gif": "image/gif",
    ".webp": "image/webp",
}


class VigiaAssistant:
    """
    Stateful wrapper around the Claude API that implements the VIGIA voice interface.

    Each call to `process()` builds a properly structured message (optionally including
    a base64-encoded image frame), streams the response, and updates session state.
    The system prompt is marked for prompt caching so repeated calls in a session
    avoid re-tokenising the large prompt.
    """

    def __init__(
        self,
        inspector_id: Optional[str] = None,
        concessao: Optional[str] = None,
        trecho: Optional[str] = None,
        turno: str = "diurno",
    ):
        self.client = anthropic.Anthropic()
        self.event_manager = EventManager(inspector_id=inspector_id)
        self.inspector_id = inspector_id
        self.concessao = concessao
        self.trecho = trecho
        self.turno = turno
        self.messages: list[dict] = []

    # ------------------------------------------------------------------ helpers

    def _context_text(self, command: str) -> str:
        lines = [f"COMANDO_VOZ: {command}"]
        if self.inspector_id:
            lines.append(f"INSPECTOR_ID: {self.inspector_id}")
        if self.concessao:
            lines.append(f"CONCESSAO: {self.concessao}")
        if self.trecho:
            lines.append(f"TRECHO: {self.trecho}")
        lines.append(f"TURNO: {self.turno}")
        lines.append(f"SESSION_ID: {self.event_manager.session_id}")
        if self.event_manager.current_event_id:
            lines.append(f"CONTEXTO_EVENTO: {self.event_manager.current_event_id}")
        return "\n".join(lines)

    @staticmethod
    def _image_block(image_path: str) -> dict:
        path = Path(image_path)
        media_type = _IMAGE_MEDIA_TYPES.get(path.suffix.lower(), "image/jpeg")
        data = base64.standard_b64encode(path.read_bytes()).decode()
        return {
            "type": "image",
            "source": {"type": "base64", "media_type": media_type, "data": data},
        }

    def _trim_history(self) -> None:
        if len(self.messages) > MAX_HISTORY:
            self.messages = self.messages[-MAX_HISTORY:]

    def _update_event_state(self, command: str) -> None:
        cmd = command.lower()
        if any(k in cmd for k in _OPEN_KEYWORDS):
            self.event_manager.open_event()
        elif any(k in cmd for k in _CLOSE_KEYWORDS):
            self.event_manager.close_event()
        elif any(k in cmd for k in _CANCEL_KEYWORDS):
            self.event_manager.cancel_event()

    # ------------------------------------------------------------------ public API

    def process(self, command: str, image_path: Optional[str] = None) -> str:
        """
        Send a voice command (and optional image frame) to VIGIA.

        Streams the response to stdout in real time and returns the full text.
        Raises anthropic.APIError subclasses on API failures.
        """
        content: list[dict] = []
        if image_path:
            content.append(self._image_block(image_path))
        content.append({"type": "text", "text": self._context_text(command)})

        self.messages.append({"role": "user", "content": content})
        self._trim_history()

        response_text = ""
        with self.client.messages.stream(
            model=MODEL,
            max_tokens=MAX_TOKENS,
            system=[
                {
                    "type": "text",
                    "text": SYSTEM_PROMPT,
                    # Cache the large system prompt across turns in the same session.
                    "cache_control": {"type": "ephemeral"},
                }
            ],
            messages=self.messages,
        ) as stream:
            for chunk in stream.text_stream:
                response_text += chunk
                print(chunk, end="", flush=True)

        print()  # newline after the streamed response

        self.messages.append({"role": "assistant", "content": response_text})
        self._update_event_state(command)

        return response_text

    def clear_history(self) -> None:
        """Reset conversation history (event state is preserved)."""
        self.messages = []
