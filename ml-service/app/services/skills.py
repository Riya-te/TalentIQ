import json
import os
import re
from pathlib import Path
from typing import Dict, List, Tuple


def _resolve_taxonomy_path() -> Path:
    candidates = [
        os.getenv("SKILL_TAXONOMY_PATH"),
        str(Path(__file__).resolve().parents[3] / "shared" / "skill_taxonomy.json"),
        str(Path(__file__).resolve().parents[2] / "shared" / "skill_taxonomy.json"),
        str(Path.cwd() / "shared" / "skill_taxonomy.json"),
        str(Path.cwd().parent / "shared" / "skill_taxonomy.json"),
    ]
    for candidate in candidates:
        if not candidate:
            continue
        p = Path(candidate)
        if p.is_file():
            return p
    raise FileNotFoundError("Unable to locate shared/skill_taxonomy.json")


def _load_taxonomy() -> Tuple[Dict[str, List[str]], Dict[str, str]]:
    taxonomy_path = _resolve_taxonomy_path()
    data = json.loads(taxonomy_path.read_text(encoding="utf-8"))
    entries = data.get("skills", [])
    if not isinstance(entries, list) or len(entries) == 0:
        raise ValueError("shared/skill_taxonomy.json must contain a non-empty 'skills' array")

    taxonomy: Dict[str, List[str]] = {}
    alias_map: Dict[str, str] = {}

    for entry in entries:
        canonical = str(entry.get("canonical", "")).strip()
        if not canonical:
            continue
        aliases = [str(a).strip() for a in entry.get("aliases", []) if str(a).strip()]
        taxonomy[canonical] = aliases
        alias_map[canonical.lower()] = canonical
        for alias in aliases:
            alias_map[alias.lower()] = canonical

    return taxonomy, alias_map


SKILL_TAXONOMY, ALIAS_TO_CANONICAL = _load_taxonomy()


def _build_alias_pattern(alias: str) -> re.Pattern:
    escaped = re.escape(alias)
    prefix = r"(?<![a-zA-Z0-9_])" if alias[0].isalnum() else ""
    suffix = r"(?![a-zA-Z0-9_+#])" if alias[-1].isalnum() else ""
    return re.compile(f"{prefix}{escaped}{suffix}", flags=re.IGNORECASE)


_COMPILED_PATTERNS: List[Tuple[str, List[re.Pattern]]] = [
    (canonical, [_build_alias_pattern(a) for a in [canonical, *aliases]])
    for canonical, aliases in SKILL_TAXONOMY.items()
]


def canonicalize_skill(raw_skill: str) -> str:
    """Maps any known alias (e.g., k8s, AWS EC2, NodeJS) to its canonical name."""
    trimmed = str(raw_skill or "").strip()
    if not trimmed:
        return ""
    return ALIAS_TO_CANONICAL.get(trimmed.lower(), trimmed)


def unique_canonical_skills(skills: List[str]) -> List[str]:
    """Canonicalizes and deduplicates a skill list case-insensitively while preserving order."""
    seen = set()
    result: List[str] = []
    for raw in skills or []:
        canonical = canonicalize_skill(raw)
        if not canonical:
            continue
        key = canonical.lower()
        if key in seen:
            continue
        seen.add(key)
        result.append(canonical)
    return result


def extract_skills(text: str) -> List[str]:
    if not text or not text.strip():
        return []
    found: List[str] = []
    for canonical, patterns in _COMPILED_PATTERNS:
        if any(p.search(text) for p in patterns):
            found.append(canonical)
    return found
