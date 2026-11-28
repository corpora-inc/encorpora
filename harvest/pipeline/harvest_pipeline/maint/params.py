"""Machine-readable parameter definitions (ArduPilot `apm.pdef.xml`) -> parameter reference tables.

The file groups parameters by the vehicle and by library (`<parameters name="BATT_">`); each
`<param>` has a name (`Rover:FORMAT_VERSION` for the vehicle's own), a display name (`humanName`),
a description (`documentation`), a user level, and fields: Units and UnitText, Range ("min max"),
Increment, RebootRequired, ReadOnly, Calibration, Values (`<values><value code=..>`) and Bitmask
(`<bitmask><bit code=..>`). A group becomes one reference table (kind `parameter`) whose rows are the
parameters in printed order; each row is its own section whose text prints every cell, so every cell
is verbatim. A vehicle prefix ("Rover:") is the group, not part of the name a technician types.

The file may name the vehicles a parameter applies to (`<field name="Vehicles">`); when it does, the
row carries that applicability. A file generated for one vehicle names none: every row applies to it.
"""

from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field


@dataclass
class Param:
    name: str
    group: str
    display: str
    description: str
    user: str | None = None
    units: str | None = None
    unit_text: str | None = None
    range: tuple[str, str] | None = None
    increment: str | None = None
    reboot: str | None = None
    read_only: str | None = None
    values: list[tuple[str, str]] = field(default_factory=list)
    bits: list[tuple[str, str]] = field(default_factory=list)
    vehicles: list[str] = field(default_factory=list)


@dataclass
class Group:
    name: str                  # as the file names it: "Rover", "BATT_", "SERVO3_"
    kind: str                  # vehicle | library
    params: list[Param]


def parse(data: bytes) -> tuple[list[Group], dict]:
    """Groups in file order, and the file's header facts (the git tag and commit it was generated from). The file
    may be gzip-compressed (how a corpus keeps it small)."""
    if data[:2] == b"\x1f\x8b":
        import gzip
        data = gzip.decompress(data)
    text = data.decode("utf-8", errors="replace")
    head = {}
    m = re.search(r"<!--\s*Generated from git tag (\S+) \(([0-9a-f]{7,40})\)\s*-->", text)
    if m:
        head = {"tag": m.group(1), "commit": m.group(2)}
    root = ET.fromstring(data)
    groups = []
    for section, kind in (("vehicles", "vehicle"), ("libraries", "library")):
        sec = root.find(section)
        if sec is None:
            continue
        for g in sec.findall("parameters"):
            ps = []
            for p in g.findall("param"):
                full = p.get("name") or ""
                name = full.split(":", 1)[1] if ":" in full else full
                fields = {f.get("name"): (f.text or "").strip() for f in p.findall("field")}
                rng = fields.get("Range", "").split()
                ps.append(Param(
                    name=name, group=g.get("name") or "", display=_ws(p.get("humanName") or ""),
                    description=_ws(p.get("documentation") or ""), user=p.get("user"),
                    units=fields.get("Units") or None, unit_text=fields.get("UnitText") or None,
                    range=(rng[0], rng[1]) if len(rng) == 2 else None, increment=fields.get("Increment") or None,
                    reboot=fields.get("RebootRequired") or None, read_only=fields.get("ReadOnly") or None,
                    values=[(v.get("code") or "", _ws(v.text or "")) for v in p.findall("values/value")],
                    bits=[(b.get("code") or "", _ws(b.text or "")) for b in p.findall("bitmask/bit")],
                    vehicles=[v.strip() for v in (fields.get("Vehicles") or "").split(",") if v.strip()]))
            if ps:
                groups.append(Group(g.get("name") or "", kind, ps))
    return groups, head


def _ws(s: str) -> str:
    return " ".join(s.split())


COLUMNS = [
    {"id": "name", "label": "Name", "role": "key"},
    {"id": "display_name", "label": "Display name", "role": "meaning"},
    {"id": "description", "label": "Description", "role": "text"},
    {"id": "units", "label": "Units", "role": "unit"},
    {"id": "range", "label": "Range", "role": "limit"},
    {"id": "increment", "label": "Increment", "role": "value"},
    {"id": "values", "label": "Values", "role": "text"},
    {"id": "bitmask", "label": "Bitmask", "role": "text"},
    {"id": "reboot_required", "label": "Reboot required", "role": "text"},
    {"id": "user", "label": "User level", "role": "text"},
]


def row(p: Param) -> tuple[dict, list[str]]:
    """(cells, the row's printed lines): every cell's text is one of the lines, so it is verbatim."""
    cells: dict = {"name": p.name}
    lines = [p.name]
    if p.display:
        cells["display_name"] = p.display
        lines.append(p.display)
    if p.description:
        cells["description"] = p.description
        lines.append(p.description)
    if p.units or p.unit_text:
        u = p.unit_text or p.units
        cells["units"] = u
        lines.append(f"Units: {u}" + (f" ({p.units})" if p.unit_text and p.units and p.units != p.unit_text else ""))
    if p.range:
        t = f"{p.range[0]} to {p.range[1]}"
        cell = {"text": t}
        try:
            lo, hi = float(p.range[0]), float(p.range[1])
            if lo <= hi:            # a range printed high to low keeps its text and gives no numbers to look up
                cell["min"], cell["max"] = lo, hi
        except ValueError:
            pass
        if p.units:
            cell["unit"] = p.units
        cells["range"] = cell
        lines.append(f"Range: {t}")
    if p.increment:
        cells["increment"] = p.increment
        lines.append(f"Increment: {p.increment}")
    if p.values:
        items = [f"{c}: {t}" for c, t in p.values]
        cells["values"] = items
        lines.append("Values: " + "; ".join(items))
    if p.bits:
        items = [f"bit {c}: {t}" for c, t in p.bits]
        cells["bitmask"] = items
        lines.append("Bitmask: " + "; ".join(items))
    if p.reboot:
        cells["reboot_required"] = p.reboot
        lines.append(f"Reboot required: {p.reboot}")
    if p.user:
        cells["user"] = p.user
        lines.append(f"User level: {p.user}")
    return cells, lines
