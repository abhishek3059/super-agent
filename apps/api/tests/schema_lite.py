"""Tiny validator for the JSON Schema subset in contracts/hq-core (no dependency). The TypeScript twin is in apps/hq/server/test/core-jobs.test.ts."""
import json
import re
from pathlib import Path

DIR = Path(__file__).resolve().parents[3] / "contracts" / "hq-core"
_TYPES = {"string": str, "boolean": bool, "object": dict, "null": type(None)}


def load(name: str) -> dict:
    return json.loads((DIR / f"{name}.schema.json").read_text())


def errors(value, schema: dict, at: str = "$") -> list[str]:
    kinds = schema["type"] if isinstance(schema["type"], list) else [schema["type"]]
    if not any(type(value) is _TYPES[k] for k in kinds):
        return [f"{at}: wrong type"]
    out = []
    if isinstance(value, str):
        if "maxLength" in schema and len(value) > schema["maxLength"]:
            out.append(f"{at}: too long")
        if "pattern" in schema and not re.search(schema["pattern"], value):
            out.append(f"{at}: pattern")
        if "enum" in schema and value not in schema["enum"]:
            out.append(f"{at}: enum")
    if isinstance(value, dict):
        props = schema.get("properties", {})
        out += [f"{at}.{k}: missing" for k in schema.get("required", []) if k not in value]
        if schema.get("additionalProperties") is False:
            out += [f"{at}.{k}: unexpected" for k in value if k not in props]
        for k, sub in props.items():
            if k in value:
                out += errors(value[k], sub, f"{at}.{k}")
    return out


def check(name: str, value) -> None:
    found = errors(value, load(name))
    assert not found, f"{name}: {found}"
