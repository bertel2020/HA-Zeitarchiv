"""Übersetzungen der Integration: jede Sprache hat dieselben Texte wie en.json (Roadmap 1.53, Phase 4).

Home Assistant nimmt translations/<sprache>.json, sobald die Datei existiert, und zeigt für fehlende
Schlüssel den rohen Schlüssel. Ein neuer Text in strings.json muss deshalb in jeder Sprache nachgezogen werden.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TRANSLATIONS = ROOT / "custom_components" / "zeitarchiv" / "translations"
PLACEHOLDER = re.compile(r"\{(\w+)\}")


def _texts(node, path=()):
    if isinstance(node, dict):
        for key, value in node.items():
            yield from _texts(value, (*path, key))
    else:
        yield "/".join(path), node


def test_every_language_has_the_texts_and_placeholders_of_english() -> None:
    english = dict(_texts(json.loads((TRANSLATIONS / "en.json").read_text(encoding="utf-8"))))
    languages = sorted(TRANSLATIONS.glob("*.json"))
    assert {path.stem for path in languages} >= {"de", "en", "fr", "es", "pt", "pl", "nl", "it"}
    for path in languages:
        texts = dict(_texts(json.loads(path.read_text(encoding="utf-8"))))
        assert set(texts) == set(english), (path.name, sorted(set(texts) ^ set(english))[:10])
        for key, text in texts.items():
            assert isinstance(text, str) and text.strip(), (path.name, key)
            assert set(PLACEHOLDER.findall(text)) == set(PLACEHOLDER.findall(english[key])), (path.name, key)
