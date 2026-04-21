#!/usr/bin/env python3
"""
VIGIA — Embedded Traffic Inspector for Meta Smart Glasses
Interactive CLI that simulates the glasses voice interface.

Usage:
    python main.py [--inspector-id ECO-2847] [--trecho "SP-300 km 142"] [--turno noturno]

Input formats:
    <voice command>                  — text command only
    img:<path/to/frame.jpg> <cmd>   — image frame + voice command
    limpar                          — clear conversation history
    sair                            — quit
"""
import argparse
import os
import sys
from pathlib import Path

from dotenv import load_dotenv

from vigia.assistant import VigiaAssistant


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        description="VIGIA Traffic Inspector CLI",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    p.add_argument("--inspector-id", default="ECO-0001", metavar="ID",
                   help="Inspector badge ID (default: ECO-0001)")
    p.add_argument("--concessao", default="Ecorodovias", metavar="NAME",
                   help="Concession name (default: Ecorodovias)")
    p.add_argument("--trecho", default=None, metavar="SECTION",
                   help="Road section, e.g. 'SP-300 km 142'")
    p.add_argument("--turno", choices=["diurno", "noturno"], default="diurno",
                   help="Shift type (default: diurno)")
    return p


def print_banner(args: argparse.Namespace, session_id: str) -> None:
    line = "─" * 64
    print(f"\n{line}")
    print("  VIGIA — Sistema de Inspeção de Tráfego  |  Meta Glass")
    print(f"  Inspector : {args.inspector_id}   Turno: {args.turno}")
    if args.trecho:
        print(f"  Trecho    : {args.trecho}")
    print(f"  Concessão : {args.concessao}")
    print(f"  Sessão    : {session_id}")
    print(line)
    print()
    print("  Comandos de voz  — ex.: 'Novo evento', 'Aciona CCO'")
    print("  Com imagem       — ex.: img:frame.jpg Novo evento")
    print("  Controles        — 'limpar' (histórico)  |  'sair'")
    print(f"\n{line}\n")


def parse_input(raw: str) -> tuple[str, str | None]:
    """
    Returns (command, image_path_or_None).
    Handles the 'img:<path> <command>' prefix syntax.
    """
    if not raw.startswith("img:"):
        return raw, None

    rest = raw[4:].strip()
    parts = rest.split(None, 1)
    if not parts:
        return "Novo evento", None

    candidate = Path(parts[0])
    if not candidate.exists():
        raise FileNotFoundError(f"Arquivo não encontrado: {parts[0]}")

    command = parts[1] if len(parts) > 1 else "Novo evento"
    return command, str(candidate)


def main() -> None:
    load_dotenv()

    if not os.getenv("ANTHROPIC_API_KEY"):
        print(
            "Erro: ANTHROPIC_API_KEY não configurada.\n"
            "Crie um arquivo .env com ANTHROPIC_API_KEY=<sua_chave> "
            "ou exporte a variável no shell."
        )
        sys.exit(1)

    args = build_parser().parse_args()

    assistant = VigiaAssistant(
        inspector_id=args.inspector_id,
        concessao=args.concessao,
        trecho=args.trecho,
        turno=args.turno,
    )

    print_banner(args, assistant.event_manager.session_id)

    while True:
        try:
            raw = input("🎤  ").strip()
        except (KeyboardInterrupt, EOFError):
            print("\nEncerrando VIGIA. Até logo.")
            break

        if not raw:
            continue

        if raw.lower() in {"sair", "exit", "quit"}:
            print("Encerrando VIGIA. Até logo.")
            break

        if raw.lower() == "limpar":
            assistant.clear_history()
            print("[Histórico de conversa limpo. Estado de eventos preservado.]\n")
            continue

        try:
            command, image_path = parse_input(raw)
        except FileNotFoundError as exc:
            print(f"[{exc}]\n")
            continue

        label = f"IMG + {command}" if image_path else command
        print(f"\n{'─'*64}")
        print(f"  {label[:60]}")
        print(f"{'─'*64}")

        try:
            assistant.process(command, image_path=image_path)
        except Exception as exc:  # noqa: BLE001
            print(f"\n[Erro na API: {exc}]")

        print(f"{'─'*64}\n")


if __name__ == "__main__":
    main()
