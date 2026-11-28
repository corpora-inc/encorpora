"""A public maintenance history -> a fleet, its history, failure modes, repeats, measured data quality, a pack.

The source is a public, multi-fleet export of defect reports (one row per report, one file per year).
Its columns are not configured: every file goes through the logs' induced-schema path
(`logs.parse_sources`, `columns: auto`, an open fleet), and the files must induce one map. A fleet is
then selected from the induced make and model roles by the corpus's designators; units are the
aircraft (or machines) the reports name, by the unit role and its second name (registration and serial
here), checked against each other across all reports.

Per report, nothing is invented: a field the report does not carry stays missing, a value that cannot
be right is flagged with why, and a report is rejected only when it is not this fleet's (its serial says
another model, its unit cannot be found) or duplicates another. Outputs, written to the work directory:

  history.jsonl        CONTRACT `history` rows (equip_id the designator, system the coded system code)
  failure_modes.json   CONTRACT `failure_mode` rows per series and system code: count, share of the
                       series' reports, example reports, a title made of the parts the reports name
  registry.json        `harvest-assets/1`: one asset per unit with its events
  quality.json         missing and placeholder rates per column (all reports and the fleet's), invalid
                       and impossible values, duplicates, part numbers written several ways, model
                       designators as written, serial prefixes
  repeats.json         repeat discrepancies: same unit, same system, within each day and hour window
  report.json          all of it summarized, with the induction report per file

`narrate` asks a model, through the pipeline's backends (cached and ledgered), to read a random sample
of the fleet's narratives alone (system, part, condition found, corrective action; closed or bounded
answers), and `compare` sets those readings beside the coded fields.

    python -m harvest_pipeline.maint.history build CORPUS.yaml --sources DIR [--pack-out DIR --harvest BIN]
    python -m harvest_pipeline.maint.history narrate CORPUS.yaml --sources DIR [--call]
    python -m harvest_pipeline.maint.history compare CORPUS.yaml --sources DIR
"""

from __future__ import annotations

import argparse
import collections
import datetime as dt
import hashlib
import json
import random
import re
import statistics
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path

import yaml

from ..corpus import harvest_home
from ..textutil import sha256_json, sha256_text, slug
from .logschema import header_tokens, is_null, norm_label, parse_date

# ---- configuration and sources ------------------------------------------------------------------------


def load_cfg(path: Path) -> dict:
    cfg = yaml.safe_load(Path(path).read_text())
    for k in ("corpus_id", "pack_id", "sources", "fleet"):
        if k not in cfg:
            raise SystemExit(f"{path}: missing {k!r}")
    cfg["_dir"] = Path(path).resolve().parent
    return cfg


def work_dir(cfg: dict) -> Path:
    d = harvest_home() / "work" / cfg["corpus_id"] / "history"
    d.mkdir(parents=True, exist_ok=True)
    return d


def verify_sources(cfg: dict, sources_dir: Path) -> list[tuple[dict, Path]]:
    """Each source file by name in `sources_dir`, refused unless its bytes and SHA-256 are the recorded ones."""
    out = []
    for s in cfg["sources"]:
        p = Path(sources_dir) / s["file"]
        if not p.exists():
            raise SystemExit(f"source {s['id']}: {s['file']} not in {sources_dir} (download it from {s['url']})")
        data = p.read_bytes()
        sha = hashlib.sha256(data).hexdigest()
        if len(data) != int(s["bytes"]) or sha != s["sha256"]:
            raise SystemExit(f"source {s['id']}: {p.name} is {len(data)} bytes, SHA-256 {sha}; the corpus records "
                             f"{s['bytes']} bytes, {s['sha256']}")
        out.append((s, p))
    return out


# ---- designators and units ----------------------------------------------------------------------------


def strip_make(model: str, make: str) -> str:
    """A model designator without the make the export sometimes writes into it ("300BEECH", "200RAYTHEON",
    "TEXTRON700"): a run of four letters or more at either end whose first four letters are the make's."""
    m, k = (model or "").strip().upper(), (make or "").strip().upper()
    if len(k) < 4:
        return m
    head = re.match(r"^([A-Z]{4,})(?=\d)", m)
    if head and head.group(1)[:4] == k[:4]:
        m = m[head.end():]
    i = m.find(k[:4], 1)
    if i > 0 and m[i:].isalpha() and re.search(r"\d", m[:i]):
        m = m[:i]                                    # "200CBEECH" -> "200C", "400ARAYTHEON" -> "400A"
    return m


def serial_prefix(serial: str) -> str:
    m = re.match(r"^([A-Z]{1,3})-?\d", (serial or "").strip().upper())
    return m.group(1) if m else ""


def norm_serial(serial: str) -> str:
    return re.sub(r"[^A-Z0-9]", "", (serial or "").upper())


_REG = re.compile(r"^[1-9]\d{0,4}[A-HJ-NP-Z]{0,2}$")


def valid_registration(reg: str, rx: re.Pattern = _REG) -> bool:
    """A registration of the register's own shape (US: a digit 1-9, up to four more digits, up to two letters,
    no I or O; the `registration_pattern` of the corpus). An operator code or a serial in the field is not one."""
    r = (reg or "").strip().upper()
    if r.startswith("N") and rx.fullmatch(r[1:]):
        r = r[1:]
    return bool(rx.fullmatch(r))


# ---- one report -----------------------------------------------------------------------------------------


@dataclass
class Report:
    rid: str                      # <source id>:<data line>
    source: str
    date: dt.date | None
    entered: dt.date | None       # the report's own date (submitted), when the file has one
    reg: str
    serial: str
    make: str
    model_written: str
    designator: str
    series: str | None
    equip_id: str | None
    hours: float | None
    hours_raw: str
    system: str
    part_name: str
    part_number: str
    condition: str
    text: str
    fields: dict
    rescued: bool = False
    unit: str | None = None
    flags: set = field(default_factory=set)
    notes: list = field(default_factory=list)
    decision: str = "accept"


def _field(rec_fields: dict, names: list[str]) -> str:
    for n in names:
        v = (rec_fields.get(n) or "").strip()
        if v and not is_null(v):
            return v
    return ""


def _coded(cfg: dict, role: str) -> list[str]:
    """Columns the corpus names for a coded field the logs' roles do not cover (system code, part name,
    part condition): the header itself is the evidence, and the induction report lists them."""
    return list((cfg.get("coded") or {}).get(role) or [])


# ---- reading every file ---------------------------------------------------------------------------------


def read_sources(cfg: dict, files: list[tuple[dict, Path]], log=sys.stderr) -> dict:
    """Every file through the induced-schema path; whole-data statistics on every report; the fleet's
    reports (and every report's unit keys, for rescuing misfiled reports of the fleet's units)."""
    from .logs import Fleet, parse_sources
    fleet_cfg = cfg["fleet"]
    makes = {m.upper() for m in fleet_cfg["makes"]}
    alias = {k.upper(): v.upper() for k, v in (fleet_cfg.get("aliases") or {}).items()}
    des = {}
    for s in fleet_cfg["series"]:
        for d in s["designators"]:
            des[str(d).upper()] = s["id"]
    open_fleet = Fleet({}, {}, {}, {}, (dt.date(1900, 1, 1), dt.date(2100, 1, 1)))
    st = {"induction": {}, "rows": {}, "columns": None, "missing": collections.Counter(),
          "placeholder": collections.Counter(), "placeholder_values": collections.defaultdict(collections.Counter),
          "part_numbers": collections.Counter(), "models_written": collections.Counter(),
          "prefix_models": collections.defaultdict(collections.Counter), "control_numbers": collections.Counter(),
          "jasc_all": collections.Counter(), "jasc_parts": collections.defaultdict(collections.Counter),
          "dates": collections.Counter(), "total": 0, "non_ascii": collections.Counter(),
          "wildcard": collections.Counter(), "hours_all": collections.Counter(), "dates_all": collections.Counter(),
          "hours_max": 0.0}
    fam: list[Report] = []
    others: dict = {}             # rid -> (registration, serial) of every other report, for rescue
    maps = []
    for spec, path in files:
        t0 = time.monotonic()
        rep: dict = {}
        recs = parse_sources(path.parent, [{"id": spec["id"], "path": path.name, "kind": "csv", "columns": "auto",
                                            "min_parse": float(cfg.get("min_parse", 0.6))}],
                             fleet=open_fleet, report=rep)
        info = next(iter(rep.values()))
        cmap = dict(info["columns"])
        maps.append({k: v for k, v in cmap.items()})
        st["induction"][spec["id"]] = {**info, "records": len(recs), "seconds": round(time.monotonic() - t0, 1)}
        st["rows"][spec["id"]] = len(recs)
        if log:
            print(f"[history] {spec['id']}: {len(recs)} reports, roles {cmap}", file=log)
        entered_col = ((info["parse"].get("date_entered") or {}).get("columns") or [None])[0]
        for k, r in enumerate(recs):
            f = r.fields
            if st["columns"] is None:
                st["columns"] = list(f)
            st["total"] += 1
            for h, v in f.items():
                v = (v or "").strip()
                if v and not v.isascii():
                    st["non_ascii"][h] += 1
                if "*" in v and h in (cmap.get("model"), cmap.get("part"), cmap.get("unit_alt")):
                    st["wildcard"][h] += 1
                if not v:
                    st["missing"][h] += 1
                elif is_null(v):
                    st["placeholder"][h] += 1
                    st["placeholder_values"][h][v] += 1
            pn = (r.part_raw or "").strip()
            if pn and not is_null(pn):
                st["part_numbers"][pn] += 1
            mk, md = (r.make_raw or "").strip().upper(), (r.model_raw or "").strip().upper()
            st["models_written"][(mk, md)] += 1
            sp = serial_prefix(r.unit_alt or "")
            norm = alias.get(md, strip_make(md, mk))
            in_fam = mk in makes and norm in des
            st["prefix_models"][sp][(des[norm] if in_fam else f"{mk} {norm}")] += 1
            cn = (f.get(_coded(cfg, "control")[0]) if _coded(cfg, "control") else "") or ""
            if cn:
                st["control_numbers"][cn.strip()] += 1
            jc = _field(f, _coded(cfg, "system"))
            if jc:
                st["jasc_all"][jc] += 1
                pnm = _field(f, _coded(cfg, "part_name"))
                if pnm:
                    st["jasc_parts"][jc][pnm] += 1
            d = parse_date(r.date_raw, r.date_fmt)
            st["dates"][d.year if d else None] += 1
            e = parse_date(f.get(entered_col), None) if entered_col else None
            fy = int(re.search(r"\d{4}", path.name).group(0)) if re.search(r"\d{4}", path.name) else None
            st["dates_all"]["unreadable" if d is None else "after_report" if e and d > e else
                            "other_year" if fy and d.year != fy else "ok"] += 1
            hv = (r.hours_raw or "").strip()
            try:
                hf = float(hv.replace(",", "")) if hv and not is_null(hv) else None
            except ValueError:
                hf = "bad"
            st["hours_all"]["missing" if hv == "" or is_null(hv) else "unreadable" if hf == "bad" else
                            "zero_or_less" if hf <= 0 else "ok"] += 1
            if isinstance(hf, float):
                st["hours_max"] = max(st["hours_max"], hf)
            line = int(r.rec_id.rsplit(":", 1)[1])
            rid = f"{spec['id']}:{line}"
            if in_fam:
                fam.append(_report(cfg, r, spec["id"], rid, norm, des[norm], entered_col))
            else:
                reg = "" if is_null(r.unit_raw) else (r.unit_raw or "").strip().upper()
                ser = "" if is_null(r.unit_alt) else norm_serial(r.unit_alt or "")
                if reg and ser:
                    others[rid] = (reg, ser)
    # one map across every file, or the files are not one source
    keys = {json.dumps(m, sort_keys=True) for m in maps}
    st["one_map"] = len(keys) == 1
    if not st["one_map"]:
        raise SystemExit(f"history: the files induce different column maps: {sorted(keys)}")
    st["map"] = maps[0]
    return {"stats": st, "fleet": fam, "others": others}


def _reread(cfg: dict, spec: dict, path: Path):
    from .logs import Fleet, parse_sources
    return parse_sources(path.parent, [{"id": spec["id"], "path": path.name, "kind": "csv", "columns": "auto",
                                        "min_parse": float(cfg.get("min_parse", 0.6))}],
                         fleet=Fleet({}, {}, {}, {}, (dt.date(1900, 1, 1), dt.date(2100, 1, 1))), report={})


def _report(cfg, r, source, rid, norm, series, entered_col) -> Report:
    f = r.fields
    fleet = cfg["fleet"]
    sid = next(s for s in fleet["series"] if s["id"] == series)
    hours = None
    hr = (r.hours_raw or "").strip()
    if hr and not is_null(hr):
        try:
            hours = float(hr.replace(",", ""))
        except ValueError:
            hours = None
    ent = parse_date(f.get(entered_col), None) if entered_col else None
    return Report(rid=rid, source=source, date=parse_date(r.date_raw, r.date_fmt), entered=ent,
                  reg="" if is_null(r.unit_raw) else (r.unit_raw or "").strip().upper(),
                  serial="" if is_null(r.unit_alt) else (r.unit_alt or "").strip().upper(),
                  make=(r.make_raw or "").strip().upper(), model_written=(r.model_raw or "").strip().upper(),
                  designator=norm, series=series, equip_id=f"{series}.{slug(norm.lower(), 24)}" if sid else None,
                  hours=hours, hours_raw=hr, system=_field(f, _coded(cfg, "system")),
                  part_name=_field(f, _coded(cfg, "part_name")), part_number=(r.part_raw or "").strip(),
                  condition=_field(f, _coded(cfg, "condition")), text=(r.symptom_text or "").strip(), fields=f)


# ---- the fleet: units, checks, decisions --------------------------------------------------------------


def family_prefixes(st: dict, fleet_cfg: dict) -> dict[str, dict]:
    """Serial prefixes by evidence in the data: for each prefix, how many reports of each series and of
    other models carry it. A prefix belongs to a series when most of its reports in the fleet are that series."""
    series = {s["id"] for s in fleet_cfg["series"]}
    out = {}
    for p, c in st["prefix_models"].items():
        if not p:
            continue
        fam = {k: v for k, v in c.items() if k in series}
        other = {k: v for k, v in c.items() if k not in series}
        if fam:
            out[p] = {"series": max(fam, key=fam.get), "fleet_reports": sum(fam.values()), "by_series": fam,
                      "other_reports": sum(other.values()), "other_models": dict(collections.Counter(other).most_common(3))}
    return out


def _primaries(reports: list[Report], rx: re.Pattern) -> dict[str, str]:
    """Each valid registration's serial: the one most of its reports give (a placeholder is no serial)."""
    by_reg: dict = collections.defaultdict(collections.Counter)
    for r in reports:
        if valid_registration(r.reg, rx) and norm_serial(r.serial):
            by_reg[r.reg][norm_serial(r.serial)] += 1
    return {reg: c.most_common(1)[0][0] for reg, c in by_reg.items()}


def rescue_candidates(reports: list[Report], others: dict, prefixes: dict, cfg: dict) -> list[str]:
    """Reports of other models that name one of the fleet's registrations with its serial, the serial's prefix
    being this fleet's in the data: the fleet's reports with a wrong model code."""
    primary = _primaries(reports, re.compile(cfg["fleet"].get("registration_pattern", _REG.pattern)))
    out = []
    for rid, (reg, ser) in others.items():
        info = prefixes.get(serial_prefix(ser))
        if reg in primary and ser and primary[reg] == ser and info and info["fleet_reports"] >= 3:
            out.append(rid)
    return out


def assign_units(reports: list[Report], prefixes: dict, cfg: dict) -> dict:
    """Units from registration and serial together: a registration's serial is the one most of its reports
    give; registrations that share that serial are one aircraft (re-registered); a report with no valid
    registration finds its unit by serial. Returns the unit table."""
    rx = re.compile(cfg["fleet"].get("registration_pattern", _REG.pattern))
    primary = _primaries(reports, rx)
    # union of registrations through a shared primary serial
    parent: dict = {}

    def find(x):
        while parent.setdefault(x, x) != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for reg, ser in primary.items():
        a, b = find("R:" + reg), find("S:" + ser)
        if a != b:
            parent[a] = b
    ser_unit = {}
    for reg, ser in primary.items():
        ser_unit[ser] = find("S:" + ser)
    for r in reports:
        reg_ok = valid_registration(r.reg, rx)
        ser = norm_serial(r.serial)
        if reg_ok and r.reg in primary:
            r.unit = find("R:" + r.reg)
            if ser and ser != primary[r.reg]:
                r.flags.add("serial_conflict")
                r.notes.append(f"serial {r.serial!r} differs from the {primary[r.reg]!r} most of this "
                               f"registration's reports give")
        elif ser and ser in ser_unit:
            r.unit = ser_unit[ser]
            if r.reg:
                r.flags.add("registration_invalid")
                r.notes.append(f"registration field {r.reg!r} is not a registration; unit found by serial {ser}")
            else:
                r.flags.add("registration_missing")
        elif reg_ok:
            r.unit = find("R:" + r.reg)       # a registration with no serial on any report
            if not ser:
                r.flags.add("serial_missing")
        elif ser:
            r.unit = find("S:" + ser)
            r.flags.add("registration_invalid" if r.reg else "registration_missing")
        else:
            r.unit = None
        p = serial_prefix(r.serial)
        info = prefixes.get(p)
        if ser and not p:
            r.flags.add("serial_no_prefix")
        elif info and info["series"] != r.series and info["fleet_reports"] >= 3:
            r.flags.add("series_serial_conflict")
            r.notes.append(f"serial prefix {p} is the {info['series']} series' in this data, the model says {r.series}")
        elif p and not info:
            pass
        elif info and info["fleet_reports"] < 3 and info["other_reports"] >= 5 and \
                info["other_reports"] >= 4 * info["fleet_reports"]:
            r.flags.add("serial_says_other_model")
            r.notes.append(f"serial prefix {p} is carried by {info['other_reports']} reports of "
                           f"{info['other_models']} and {info['fleet_reports']} of this fleet")
    # unit names: the most reported registration, else the serial
    names: dict = collections.defaultdict(collections.Counter)
    sers: dict = collections.defaultdict(collections.Counter)
    for r in reports:
        if r.unit:
            if valid_registration(r.reg, rx):
                names[r.unit][r.reg] += 1
            if norm_serial(r.serial):
                sers[r.unit][norm_serial(r.serial)] += 1
    units = {}
    for u in {r.unit for r in reports if r.unit}:
        reg = names[u].most_common(1)[0][0] if names[u] else None
        ser = sers[u].most_common(1)[0][0] if sers[u] else None
        aid = f"N{reg}" if reg else f"SN-{ser}"
        units[u] = {"asset_id": aid, "registrations": sorted(names[u]), "serials": sorted(sers[u])}
    for r in reports:
        if r.unit:
            r.unit = units[r.unit]["asset_id"]
    return {"units": units}


def check(reports: list[Report], cfg: dict, retrieved: dt.date) -> None:
    """Invalid and impossible values, flagged with why. Hours: positive, and on the unit's own line (a
    meter does not run backwards between reports, and does not jump far beyond what the unit flies)."""
    for r in reports:
        if r.date is None:
            r.flags.add("date_invalid")
        elif r.date > retrieved:
            r.flags.add("date_future")
        if r.date and r.entered and r.date > r.entered:
            r.flags.add("date_after_report")
            r.notes.append(f"the difficulty date {r.date} is after the report's own date {r.entered}")
        if r.hours_raw and r.hours is None:
            r.flags.add("hours_unreadable")
        if r.hours is not None and r.hours <= 0:
            r.flags.add("hours_invalid")
        if not r.system or not re.fullmatch(r"\d{4}", r.system):
            r.flags.add("system_invalid")
        if not norm_serial(r.serial):
            r.flags.add("serial_missing")             # empty, or a placeholder ("UNKNOWN", "NA")
    by_unit = collections.defaultdict(list)
    for r in reports:
        if r.unit and r.date and r.hours and r.hours > 0:
            by_unit[r.unit].append(r)
    for u, rs in by_unit.items():
        for r in rs:
            # a meter only rises: an earlier report above this reading, or a later one below it, disagrees with
            # it. A reading most of the unit's other readings (on other days) disagree with is off the line; one
            # wild reading does not put the good ones off it. With one other reading, nothing says which is wrong.
            others_ = [o for o in rs if o is not r and o.date != r.date]
            bad = [o for o in others_ if (o.date < r.date and o.hours > r.hours + 1.0) or
                   (o.date > r.date and o.hours < r.hours - 1.0)]
            if len(others_) >= 2 and len(bad) > len(others_) / 2:
                r.flags.add("hours_off_line")
                r.notes.append(f"{r.hours:g} h disagrees with {len(bad)} of the unit's {len(others_)} other readings")
            elif len(others_) == 1 and bad:
                r.flags.add("hours_conflict")


def decide(reports: list[Report]) -> None:
    for r in reports:
        if r.unit is None:
            r.decision = "reject"
            r.notes.append("no registration or serial names a unit")
        elif "serial_says_other_model" in r.flags:
            r.decision = "reject"
            r.notes.append("not this fleet: its serial is another model's")
        elif r.date is None:
            r.decision = "reject"
            r.notes.append("no usable date")


_SIDE = r"\b(?:LH|RH|L/H|R/H|LEFT|RIGHT|INBD|OUTBD|INBOARD|OUTBOARD|FWD|AFT|UPPER|LOWER|UPR|LWR|NO\.?\s*\d+|#\d+)\b"


def _marks(text: str) -> tuple:
    """What tells two findings apart when their words are the same: the numbers and the sides and positions
    a report prints (o'clock positions, depths, dash numbers, LH or RH, inboard or outboard)."""
    t = text.upper()
    return (tuple(sorted(re.findall(r"\d+(?:\.\d+)?", t))),
            tuple(sorted(x.replace("/", "") for x in re.findall(_SIDE, t))))


def duplicates(reports: list[Report], jaccard: float = 0.6) -> dict:
    """The same event reported twice: the same unit and system within a day, nearly the same words, and the
    same numbers, sides and positions (one report per finding is the export's practice: the bracket on the
    left and the one on the right are two reports, not a duplicate). The first stays; the other is rejected
    and points at it. A control number written twice is counted too."""
    words = {r.rid: set(re.findall(r"[A-Z]{3,}", r.text.upper())) for r in reports}
    marks = {r.rid: _marks(r.text) for r in reports}
    keep = sorted((r for r in reports if r.decision != "reject"), key=lambda r: (r.unit, r.date, r.rid))
    out = {"exact": 0, "near": 0, "same_control_number": 0, "pairs": []}
    ctl = collections.defaultdict(list)
    for r in keep:
        cn = r.fields.get("_control")
        if cn:
            ctl[cn].append(r)
    for i, a in enumerate(keep):
        if a.decision == "reject":
            continue
        for b in keep[i + 1:]:
            if b.unit != a.unit or (b.date - a.date).days > 1:
                break
            if b.decision == "reject" or b.system != a.system:
                continue
            wa, wb = words[a.rid], words[b.rid]
            sim = len(wa & wb) / (len(wa | wb) or 1)
            exact = " ".join(a.text.split()) == " ".join(b.text.split())
            if exact or (sim >= jaccard and marks[a.rid] == marks[b.rid]):
                b.decision = "reject"
                b.flags.add("duplicate")
                b.notes.append(f"a duplicate of {a.rid} ({'same narrative' if exact else f'{sim:.0%} of words shared'})")
                out["exact" if exact else "near"] += 1
                out["pairs"].append([a.rid, b.rid, round(sim, 3)])
    for cn, rs in ctl.items():
        if len(rs) > 1:
            out["same_control_number"] += len(rs) - 1
    return out


def repeats(reports: list[Report], days: list[int], hours: list[int]) -> dict:
    """Repeat discrepancy: an earlier accepted report on the same unit and the same system within the window
    (days; or flight hours, where both reports carry hours). Reported for the four-digit system code and for
    its two-digit chapter. Reports of the same day are one inspection's findings (the left bracket and the
    right one), not a defect come back: a repeat is at least a day, and some hours, later."""
    same_day = sum(1 for r in reports if r.decision != "reject" and any(
        o is not r and o.decision != "reject" and o.unit == r.unit and o.system == r.system and o.date == r.date
        for o in reports))
    acc = [r for r in reports if r.decision != "reject"]
    by = collections.defaultdict(list)
    for r in acc:
        by[r.unit].append(r)
    res = {}
    for level, key in (("system", lambda r: r.system), ("chapter", lambda r: r.system[:2])):
        out = {}
        for w in days:
            n = 0
            for rs in by.values():
                for r in rs:
                    if any(o is not r and key(o) == key(r) and 0 < (r.date - o.date).days <= w for o in rs):
                        n += 1
                        if level == "system":
                            r.flags.add(f"repeat_{w}d")
            out[f"{w}d"] = {"repeats": n, "reports": len(acc), "share": round(n / len(acc), 4) if acc else None}
        with_h = [r for r in acc if r.hours]
        for w in hours:
            n = 0
            for rs in by.values():
                for r in rs:
                    if not r.hours:
                        continue
                    if any(o is not r and o.hours and key(o) == key(r) and 0 < r.hours - o.hours <= w and
                           (r.date - o.date).days > 0 and "hours_off_line" not in o.flags | r.flags for o in rs):
                        n += 1
                        if level == "system":
                            r.flags.add(f"repeat_{w}h")
            out[f"{w}h"] = {"repeats": n, "reports_with_hours": len(with_h),
                            "share": round(n / len(with_h), 4) if with_h else None}
        res[level] = out
    res["same_day_same_system_reports"] = same_day
    return res


# ---- outputs -------------------------------------------------------------------------------------------


def failure_modes(reports: list[Report], cfg: dict, examples: int = 3) -> list[dict]:
    acc = [r for r in reports if r.decision != "reject" and "system_invalid" not in r.flags]
    by = collections.defaultdict(list)
    tot = collections.Counter()
    for r in acc:
        by[(r.series, r.system)].append(r)
        tot[r.series] += 1
    out = []
    for (series, sysc), rs in by.items():
        parts = collections.Counter(r.part_name for r in rs if r.part_name)
        conds = collections.Counter(r.condition for r in rs if r.condition)
        top = ", ".join(f"{p} ({n})" for p, n in parts.most_common(3))
        title = f"JASC {sysc}" + (f": {top}" if top else "")
        ex = sorted(rs, key=lambda r: (-len(r.text) if len(r.text) < 900 else 0, r.rid))[:examples]
        out.append({"mode_id": f"fm-{series}-{sysc}", "equip_id": series, "system": sysc, "title": title,
                    "count": len(rs), "share": round(len(rs) / tot[series], 4), "tree_id": None,
                    "examples": json.dumps([f"{r.date} {r.designator}: {r.text[:600]}" for r in ex], ensure_ascii=False),
                    "_parts": parts.most_common(5), "_conditions": conds.most_common(5),
                    "_units": len({r.unit for r in rs})})
    out.sort(key=lambda m: (m["equip_id"], -m["count"], m["system"]))
    return out


def history_rows(reports: list[Report]) -> list[dict]:
    rows = []
    for r in reports:
        if r.decision == "reject":
            continue
        attrs = {"asset_id": r.unit, "registration": r.reg or None, "serial": r.serial or None,
                 "model_as_written": r.model_written, "designator": r.designator, "series": r.series,
                 "hours": r.hours, "part_name": r.part_name or None, "part_number": r.part_number or None,
                 "condition": r.condition or None, "decision": r.decision, "flags": sorted(r.flags),
                 "notes": r.notes, "rescued": r.rescued, "record": r.rid,
                 "coded": {k: v for k, v in r.fields.items() if k in r.fields.get("_coded_keys", ()) and v}}
        rows.append({"event_id": f"sdr:{slug(r.rid, 60)}", "equip_id": r.equip_id, "system": r.system or None,
                     "date": r.date.isoformat(), "text": r.text, "source_id": r.source,
                     "attrs": json.dumps(attrs, ensure_ascii=False, sort_keys=True, default=str)})
    return rows


def registry(reports: list[Report], units: dict) -> dict:
    by = collections.defaultdict(list)
    for r in reports:
        if r.decision != "reject":
            by[r.unit].append(r)
    assets = []
    for u in sorted(units.values(), key=lambda x: x["asset_id"]):
        rs = sorted(by.get(u["asset_id"], []), key=lambda r: (r.date, r.rid))
        if not rs:
            continue
        eq = collections.Counter(r.equip_id for r in rs).most_common(1)[0][0]
        hours = max((r.hours for r in rs if r.hours and "hours_off_line" not in r.flags), default=None)
        assets.append({"asset_id": u["asset_id"], "equip_id": eq, "serial": (u["serials"] or [None])[0],
                       "name": u["asset_id"], "hours": hours,
                       "attrs": {"registrations": u["registrations"], "serials": u["serials"],
                                 "designators": sorted({r.designator for r in rs})},
                       "events": [{"date": r.date.isoformat(), "system": r.system or None, "symptom_id": None,
                                   "tree_id": None, "text": r.text[:600]} for r in rs]})
    return {"format": "harvest-assets/1", "assets": assets}


def part_number_formats(counts: collections.Counter) -> dict:
    """Part numbers written several ways: the same characters once dashes, spaces, dots and slashes are
    dropped, written differently (a dash here, none there)."""
    groups = collections.defaultdict(collections.Counter)
    for p, n in counts.items():
        k = re.sub(r"[^A-Z0-9]", "", p.upper())
        if len(k) >= 4:
            groups[k][p] += n
    multi = {k: v for k, v in groups.items() if len(v) > 1}
    reps = sum(sum(v.values()) for v in multi.values())
    allr = sum(sum(v.values()) for v in groups.values())
    ex = sorted(multi.values(), key=lambda v: -sum(v.values()))[:8]
    return {"distinct_numbers": len(groups), "numbers_written_several_ways": len(multi),
            "share_of_numbers": round(len(multi) / len(groups), 4) if groups else None,
            "reports_carrying_them": reps, "share_of_reports": round(reps / allr, 4) if allr else None,
            "examples": [dict(v) for v in ex]}


def part_number_in_text(reports: list[Report]) -> dict:
    """A coded part number beside the narrative of the same report: printed the same, printed in another
    format (the same characters with dashes, spaces or dots), or not printed; and the narrative's own part
    numbers that are no coded one."""
    out = collections.Counter()
    examples = []
    for r in reports:
        pn = re.sub(r"[^A-Z0-9]", "", r.part_number.upper()) if r.part_number and not is_null(r.part_number) else ""
        if not pn:
            continue
        toks = re.findall(r"[A-Z0-9][A-Z0-9\-./]*[A-Z0-9]", r.text.upper())
        same = r.part_number.upper() in toks
        other = [t for t in toks if t != r.part_number.upper() and re.sub(r"[^A-Z0-9]", "", t) == pn]
        if same:
            out["printed_same"] += 1
        elif other:
            out["printed_other_format"] += 1
            if len(examples) < 5:
                examples.append([r.part_number, other[0]])
        else:
            out["not_printed"] += 1
    n = sum(out.values())
    return {"reports_with_coded_number": n, **dict(out),
            "share_other_format": round(out["printed_other_format"] / n, 4) if n else None, "examples": examples}


def quality(st: dict, reports: list[Report], dups: dict, prefixes: dict, fleet_cfg: dict) -> dict:
    total = st["total"]
    cols = st["columns"] or []
    allq = {h: {"empty": round(st["missing"][h] / total, 4), "placeholder": round(st["placeholder"][h] / total, 4),
                "missing": round((st["missing"][h] + st["placeholder"][h]) / total, 4),
                "placeholders": dict(st["placeholder_values"][h].most_common(4))} for h in cols}
    fam_n = len(reports)
    famq = {}
    for h in cols:
        e = sum(1 for r in reports if not (r.fields.get(h) or "").strip())
        p = sum(1 for r in reports if (r.fields.get(h) or "").strip() and is_null(r.fields.get(h)))
        famq[h] = {"empty": round(e / fam_n, 4), "placeholder": round(p / fam_n, 4), "missing": round((e + p) / fam_n, 4)}
    flags = collections.Counter(f for r in reports for f in r.flags if not f.startswith("repeat_"))
    lag = [(r.entered - r.date).days for r in reports if r.entered and r.date]
    pn_all = part_number_formats(st["part_numbers"])
    pn_fam = part_number_formats(collections.Counter(r.part_number for r in reports if r.part_number and not
                                                     is_null(r.part_number)))
    written = collections.Counter()
    for r in reports:
        written[(r.make, r.model_written)] += 1
    des = {str(d).upper() for s in fleet_cfg["series"] for d in s["designators"]}
    beech_like = {k: v for k, v in st["models_written"].items() if k[0] in {m.upper() for m in fleet_cfg["makes"]}}
    malformed = {f"{k[0]} {k[1]}": v for k, v in beech_like.items()
                 if not re.fullmatch(r"[A-Z]{0,2}\d{1,4}[A-Z]{0,4}", strip_make(k[1], k[0]))}
    return {
        "reports_all": total, "reports_fleet": fam_n,
        "missing_all": allq, "missing_fleet": famq,
        "flags_fleet": dict(flags.most_common()),
        "flag_rates_fleet": {k: round(v / fam_n, 4) for k, v in flags.most_common()},
        "report_lag_days": {"n": len(lag), "median": statistics.median(lag) if lag else None,
                            "p90": sorted(lag)[int(0.9 * (len(lag) - 1))] if lag else None,
                            "over_365": sum(1 for x in lag if x > 365), "negative": sum(1 for x in lag if x < 0)},
        "duplicates_fleet": {k: v for k, v in dups.items() if k != "pairs"},
        "duplicate_control_numbers_all": sum(n - 1 for n in st["control_numbers"].values() if n > 1),
        "part_numbers_all": pn_all, "part_numbers_fleet": pn_fam,
        "part_numbers_punctuated_all": round(sum(n for p, n in st["part_numbers"].items() if re.search(r"[-./ ]", p))
                                             / (sum(st["part_numbers"].values()) or 1), 4),
        "part_number_coded_vs_narrative_fleet": part_number_in_text(reports),
        "models_written_fleet": {f"{a} {b}": n for (a, b), n in written.most_common()},
        "designators_malformed_same_makes": malformed,
        "designators": sorted(des),
        "serial_prefixes": prefixes,
        "non_ascii_cells_all": dict(st["non_ascii"].most_common()),
        "wildcard_cells_all": dict(st["wildcard"]),
        "dates_all": dict(st["dates_all"]), "hours_all": {**dict(st["hours_all"]), "max": st["hours_max"]},
        "difficulty_years_all": {str(k): v for k, v in sorted(st["dates"].items(), key=lambda kv: (kv[0] is None, kv[0] or 0))},
    }


# ---- the pack ------------------------------------------------------------------------------------------


def _ref_tables(st: dict, reports: list[Report], fleet_cfg: dict) -> list[dict]:
    """Reference tables made from the data itself. System codes: the data gives no titles, so the title
    column is left out and the parts the reports name under each code stand beside it, labelled as such."""
    fam_by = collections.Counter(r.system for r in reports if r.decision != "reject")
    rows = []
    for code, n in sorted(st["jasc_all"].items()):
        if not re.fullmatch(r"\d{4}", code):
            continue
        parts = [p for p, _ in st["jasc_parts"][code].most_common(3)]
        cells = {"code": code, "reports_all": str(n), "reports_fleet": str(fam_by.get(code, 0))}
        if parts:
            cells["parts_reported"] = parts
        rows.append(cells)
    jasc = {"table_id": "jasc-codes", "title": "System codes in the reports (titles not given by the data)",
            "kind": "other", "columns": [{"id": "code", "label": "JASC code", "role": "code"},
                                          {"id": "parts_reported", "label": "Part names most reported under it",
                                           "role": "item"},
                                          {"id": "reports_all", "label": "Reports, all fleets", "role": "value"},
                                          {"id": "reports_fleet", "label": "Reports, this fleet", "role": "value"}],
            "rows": rows}
    written = collections.Counter((r.make, r.model_written, r.designator, r.series) for r in reports)
    mrows = [{"written": f"{mk} {md}", "designator": d, "series": s, "reports": str(n)}
             for (mk, md, d, s), n in sorted(written.items(), key=lambda kv: (kv[0][3] or "", -kv[1]))]
    models = {"table_id": "model-designators", "title": "Model designators as the reports write them",
              "kind": "other", "columns": [{"id": "written", "label": "Make and model as written", "role": "key"},
                                            {"id": "designator", "label": "Designator", "role": "value"},
                                            {"id": "series", "label": "Series", "role": "applicability"},
                                            {"id": "reports", "label": "Reports", "role": "value"}],
              "rows": mrows}
    return [jasc, models]


def _table_text(t: dict) -> str:
    lines = [t["title"], " | ".join(c["label"] for c in t["columns"])]
    for row in t["rows"]:
        lines.append(" | ".join("; ".join(v) if isinstance(v, list) else str(v)
                                for v in (row.get(c["id"], "") for c in t["columns"])))
    return "\n".join(lines)


def build_pack(cfg: dict, files, st: dict, reports: list[Report], hist: list[dict], modes: list[dict],
               out_dir: Path, harvest: str | None, pubkey: str | None, log=sys.stderr) -> dict:
    from ..model import Node, ParsedDoc
    from ..pack import write_pack
    from ..stage import Stage
    from .build import verify_graph
    wd = work_dir(cfg)
    stage = Stage(wd / "stage-history.sqlite")
    for spec, _ in files:
        stage.add_source({"source_id": spec["id"], "title": spec["title"], "publisher": cfg["publisher"],
                          "url": spec["url"], "edition": spec.get("edition") or spec["file"],
                          "retrieved_at": spec["retrieved_at"], "sha256": spec["sha256"], "media_type": "text/csv",
                          "license": cfg["license"]})
    tables = _ref_tables(st, reports, cfg["fleet"])
    derived = cfg["derived_source"]
    stage.add_source({"source_id": derived["id"], "title": derived["title"], "publisher": cfg["publisher"],
                      "url": cfg["sources"][0]["url"], "edition": ", ".join(s["file"] for s, _ in files),
                      "retrieved_at": max(s["retrieved_at"] for s, _ in files),
                      "sha256": sha256_json([s["sha256"] for s, _ in files]), "media_type": "text/csv",
                      "license": cfg["license"]})
    root = Node(f"{derived['id']}", "chapter", derived["title"], heading=derived["title"])
    for t in tables:
        root.add(Node(f"{derived['id']}/{t['table_id']}", "section", t["title"], heading=t["title"],
                      own_text=_table_text(t)))
    stage.add_doc(ParsedDoc(derived["id"], [root]))
    fleet = cfg["fleet"]
    equip = [{"id": fleet["id"], "name": fleet["name"]}]
    seen = set()
    for s in fleet["series"]:
        equip.append({"id": s["id"], "parent": fleet["id"], "name": s["name"]})
    for r in reports:
        if r.decision != "reject" and r.equip_id not in seen:
            seen.add(r.equip_id)
            equip.append({"id": r.equip_id, "parent": r.series, "name": r.designator})
    stage.add_equipment(equip)
    for e in equip[1 + len(fleet["series"]):]:
        stage.conn.execute("INSERT OR IGNORE INTO equip_ident (equip_id, kind, pattern) VALUES (?,?,?)",
                           (e["id"], "model", e["name"]))
    prov = {"prov_id": "history-rules", "backend": "rules", "model": "rules", "prompt_id": "maint.history",
            "prompt_version": "1", "prompt_sha256": sha256_json({"v": 1}), "input_sha256": sha256_json(
                [s["sha256"] for s, _ in files]), "output_sha256": sha256_json([t["rows"] for t in tables]),
            "created_at": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat(),
            "verifier": "data", "verdict": "pass", "notes": "tables counted from the reports"}
    stage.add_provenance(prov)
    for t in tables:
        stage.conn.execute("INSERT INTO ref_table (table_id, title, kind, section_id, columns, lang, prov_id) "
                           "VALUES (?,?,?,?,?,?,?)", (t["table_id"], t["title"], t["kind"],
                                                      f"{derived['id']}/{t['table_id']}",
                                                      json.dumps(t["columns"]), "en", "history-rules"))
        for k, row in enumerate(t["rows"], 1):
            stage.conn.execute("INSERT INTO ref_row (table_id, ord, cells, section_id, lang, prov_id) VALUES "
                               "(?,?,?,?,?,?)", (t["table_id"], k, json.dumps(row, ensure_ascii=False),
                                                 f"{derived['id']}/{t['table_id']}", "en", "history-rules"))
    for row in hist:
        # a history row ships with a passing provenance (CONTRACT "Maintenance tables"): how the report was read
        pid = sha256_text(f"history|{row['event_id']}")[:20]
        stage.add_provenance({
            "prov_id": pid, "backend": "deterministic", "model": "maint-history:rules", "prompt_id": "maint.history",
            "prompt_version": "1", "prompt_sha256": "", "input_sha256": sha256_text(f"{row['source_id']}|{row['event_id']}"),
            "output_sha256": sha256_json(row), "created_at": "",
            "verifier": "maint-history: induced columns, units by registration and serial, date and hours checks",
            "verdict": "pass", "notes": json.dumps({"row": f"history:{row['event_id']}", "source": row["source_id"]},
                                                   ensure_ascii=False)})
        stage.insert("history", row, prov_id=pid, replace=True)
    for m in modes:
        stage.conn.execute("INSERT INTO failure_mode VALUES (:mode_id,:equip_id,:system,:title,:count,:share,"
                           ":tree_id,:examples)", m)
    stage.commit()
    meta = {"repeat_window_days": str(cfg["fleet"]["windows_days"][0]), "min_reader": "2",
            "attribution": cfg["attribution"], "license": cfg["license"], "license_basis": cfg["license_basis"]}
    res = write_pack(stage, out_dir, cfg["pack_id"], str(cfg.get("version") or f"{dt.date.today():%Y.%m.%d}-1"),
                     cfg["corpus_id"], None, release=True, bake_backends={"history": "rules"}, lang="en",
                     extra_meta=meta)
    rep = verify_graph(harvest, out_dir, pubkey) if harvest else {"ok": None}
    stage.conn.close()
    return {"pack": res, "verify": rep}


# ---- narratives read by a model ----------------------------------------------------------------------

NARR_ACTIONS = ["replaced", "repaired", "adjusted or rigged", "cleaned, serviced or lubricated",
                "reset, re-secured or reconnected", "inspected or tested, no fault found", "deferred or not done",
                "other", "not stated"]
NARR_PROMPT_VERSION = "1"


def narrative_conditions(reports: list[Report]) -> list[str]:
    """The closed set of conditions: those the fleet's reports code (the data's own vocabulary)."""
    c = collections.Counter(r.condition for r in reports if r.condition)
    return sorted(c) + ["other", "not stated"]


def sample_reports(reports: list[Report], n: int, seed: int) -> list[Report]:
    pool = sorted((r for r in reports if r.decision != "reject" and len(r.text) >= 20), key=lambda r: r.rid)
    return random.Random(seed).sample(pool, min(n, len(pool)))


def make_reader(author: dict, cache_dir: Path, offline: bool, ledger_path: Path, log=sys.stderr):
    """Closed and bounded questions on each narrative alone: system (a four-digit JASC code or unknown), the
    part (as written, at most 60 characters), the condition found (the coded vocabulary), the corrective action."""
    from ..backends import BackendError, Request, Runner, UsageLimitReached, make_backend
    from ..cache import ResponseCache
    from .extract import Arm, Ledger, _now
    spec = Arm("history-narrative", author, images=False).spec
    stats = {"calls": 0, "cached": 0, "missing": 0, "input_tokens": 0, "output_tokens": 0, "cost_usd": 0.0}
    ledger = Ledger(ledger_path)
    system = ("You read FAA Service Difficulty Report narratives written by aircraft mechanics and pilots "
              "(abbreviations and misspellings are normal). Read each narrative alone: use nothing but its words. "
              "For each report give: the aircraft system as the four-digit JASC code the narrative's subject belongs "
              "to (\"unknown\" when the narrative does not say enough); the part the report is about, as the "
              "narrative names it (\"\" when it names none); the condition found, from the listed options "
              "(\"not stated\" when it does not say); and the corrective action taken, from the listed options.")

    def read(batch: list[Report], conditions: list[str]) -> dict:
        ids = [f"r{k}" for k in range(len(batch))]
        item = {"type": "object", "additionalProperties": False,
                "required": ["system", "part", "condition", "action"],
                "properties": {"system": {"type": "string", "pattern": "^(\\d{4}|unknown)$"},
                               "part": {"type": "string", "maxLength": 60},
                               "condition": {"type": "string", "enum": conditions},
                               "action": {"type": "string", "enum": NARR_ACTIONS}}}
        schema = {"type": "object", "additionalProperties": False, "required": ["reports"],
                  "properties": {"reports": {"type": "object", "additionalProperties": False, "required": ids,
                                             "properties": {i: item for i in ids}}}}
        prompt = ("Conditions: " + "; ".join(conditions) + "\nActions: " + "; ".join(NARR_ACTIONS) + "\n\n" +
                  "\n\n".join(f"[{i}] {r.text}" for i, r in zip(ids, batch)))
        isha = sha256_json({"system": system, "schema": schema, "prompt": prompt})
        cache = ResponseCache(cache_dir)
        try:
            hit = cache.get("maint.history.narrative", NARR_PROMPT_VERSION, isha, spec)
            if hit is not None:
                stats["cached"] += 1
                out = hit["output"]["reports"]
            elif offline:
                stats["missing"] += 1
                return {}
            else:
                backend = make_backend(author)
                t0 = time.monotonic()
                try:
                    resp = Runner(backend, 1).call(Request(system=system, prompt=prompt, schema=schema, name="readings",
                                                           max_tokens=4000))
                except (BackendError, UsageLimitReached) as e:
                    print(f"[history] narrative batch: {e}", file=log)
                    return {}
                secs = round(time.monotonic() - t0, 2)
                cache.put({"task": "maint.history.narrative", "prompt_version": NARR_PROMPT_VERSION,
                           "input_sha256": isha, "model": spec, "key": ",".join(r.rid for r in batch),
                           "backend": backend.name, "model_id": resp.model_id, "created_at": _now(),
                           "output": resp.output, "usage": {**resp.usage, "seconds": secs}})
                stats["calls"] += 1
                for k in ("input_tokens", "output_tokens"):
                    stats[k] += int(resp.usage.get(k, 0))
                stats["cost_usd"] += float(resp.usage.get("cost_usd", 0.0))
                ledger.add({"at": _now(), "arm": f"history:{spec}", "backend": backend.name, "model": resp.model_id,
                            "unit": ",".join(r.rid for r in batch), "questions": len(batch),
                            "input_tokens": resp.usage.get("input_tokens", 0),
                            "output_tokens": resp.usage.get("output_tokens", 0),
                            "cost_usd": round(float(resp.usage.get("cost_usd", 0.0)), 6), "seconds": secs})
                out = resp.output["reports"]
        finally:
            cache.close()
        return {r.rid: out[i] for i, r in zip(ids, batch) if i in out}

    read.stats = stats
    return read


_GENERIC = {"ASSY", "ASSEMBLY", "UNIT", "PANEL", "LH", "RH", "LEFT", "RIGHT", "NO", "THE", "AND", "OF", "FWD", "AFT",
            "LOWER", "UPPER", "INBOARD", "OUTBOARD", "SYSTEM", "AIRCRAFT"}


def _part_words(s: str) -> set[str]:
    ws = {w for w in re.findall(r"[A-Z]{3,}", (s or "").upper()) if w not in _GENERIC}
    return {w[:-1] if w.endswith("S") and len(w) > 4 else w for w in ws}


def compare(reports: list[Report], readings: dict) -> dict:
    """Narrative readings beside the coded fields: system (four digits; two-digit chapter), part (a shared
    content word), condition (the same coded word)."""
    rows = []
    for r in reports:
        a = readings.get(r.rid)
        if not a:
            continue
        sys_ok = a["system"] == r.system
        chap_ok = a["system"][:2] == r.system[:2] if a["system"] != "unknown" else False
        cw, aw = _part_words(r.part_name), _part_words(a["part"])
        part_ok = bool(cw & aw) if cw and aw else (not cw and not aw)
        cond_ok = a["condition"] == r.condition if r.condition else a["condition"] == "not stated"
        rows.append({"rid": r.rid, "text": r.text, "coded": {"system": r.system, "part": r.part_name,
                                                            "condition": r.condition or None},
                     "reading": a, "agree": {"system": sys_ok, "chapter": chap_ok, "part": part_ok,
                                             "condition": cond_ok}})
    n = len(rows)
    rate = {k: round(sum(x["agree"][k] for x in rows) / n, 4) if n else None
            for k in ("system", "chapter", "part", "condition")}
    unknown = sum(1 for x in rows if x["reading"]["system"] == "unknown")
    acts = collections.Counter(x["reading"]["action"] for x in rows)
    return {"n": n, "agreement": rate, "counts": {k: sum(x["agree"][k] for x in rows) for k in
                                                 ("system", "chapter", "part", "condition")},
            "system_unknown": unknown, "actions": dict(acts.most_common()),
            "disagree_any": sum(1 for x in rows if not all(x["agree"][k] for k in ("system", "part", "condition"))),
            "rows": rows}


# ---- the run -------------------------------------------------------------------------------------------


def run(cfg_path: Path, sources_dir: Path, log=sys.stderr) -> dict:
    cfg = load_cfg(cfg_path)
    files = verify_sources(cfg, sources_dir)
    data = read_sources(cfg, files, log=log)
    st, reports, others = data["stats"], data["fleet"], data["others"]
    ctl = _coded(cfg, "control")
    for r in reports:
        if ctl:
            r.fields["_control"] = (r.fields.get(ctl[0]) or "").strip()
    prefixes = family_prefixes(st, cfg["fleet"])
    rescued = rescue_candidates(reports, others, prefixes, cfg)
    # rescued reports: the same unit under another model's code; kept, flagged
    want = collections.defaultdict(set)
    for rid in rescued:
        src, row = rid.rsplit(":", 1)
        want[src].add(int(row))
    recs = []
    for spec, path in files:
        if spec["id"] in want:
            recs += [(f"{spec['id']}:{x.rec_id.rsplit(':', 1)[1]}", x) for x in _reread(cfg, spec, path)
                     if int(x.rec_id.rsplit(":", 1)[1]) in want[spec["id"]]]
    for rid, rec in recs:
        src = rid.split(":")[0]
        reg = (rec.unit_raw or "").strip().upper()
        series_by_reg = collections.Counter(r.series for r in reports if r.reg == reg)
        series = series_by_reg.most_common(1)[0][0]
        des = collections.Counter(r.designator for r in reports if r.reg == reg).most_common(1)[0][0]
        ent = ((st["induction"][src]["parse"].get("date_entered") or {}).get("columns") or [None])[0]
        rr = _report(cfg, rec, src, rid, des, series, ent)
        rr.rescued = True
        rr.flags.add("model_code_conflict")
        rr.notes.append(f"coded {rr.make} {rr.model_written}; its registration and serial are this fleet's {des}")
        if ctl:
            rr.fields["_control"] = (rr.fields.get(ctl[0]) or "").strip()
        reports.append(rr)
    unit_info = assign_units(reports, prefixes, cfg)
    retrieved = max(dt.date.fromisoformat(s["retrieved_at"][:10]) for s, _ in files)
    check(reports, cfg, retrieved)
    decide(reports)
    dups = duplicates(reports, float(cfg["fleet"].get("duplicate_jaccard", 0.6)))
    reps = repeats(reports, cfg["fleet"]["windows_days"], cfg["fleet"]["windows_hours"])
    for r in reports:
        if r.decision == "accept" and (r.rescued or r.flags & {"registration_invalid"}):
            r.decision = "corrected"
    keys = set()
    for role in ("system", "part_name", "condition", "coded_extra"):
        keys.update(_coded(cfg, role))
    for r in reports:
        r.fields["_coded_keys"] = sorted(keys)
    modes = failure_modes(reports, cfg)
    hist = history_rows(reports)
    reg = registry(reports, unit_info["units"])
    q = quality(st, reports, dups, prefixes, cfg["fleet"])
    acc = [r for r in reports if r.decision != "reject"]
    summary = {
        "reports_per_file": st["rows"], "reports_all": st["total"], "one_map": st["one_map"], "map": st["map"],
        "induction": st["induction"],
        "fleet": {"reports": len(reports), "rescued": sum(r.rescued for r in reports),
                  "decisions": dict(collections.Counter(r.decision for r in reports)),
                  "accepted": len(acc), "units": len({r.unit for r in acc}),
                  "systems": len({r.system for r in acc if r.system}),
                  "per_series": dict(collections.Counter(r.series for r in acc)),
                  "per_designator": dict(collections.Counter(r.designator for r in acc).most_common()),
                  "per_year": dict(sorted(collections.Counter(r.date.year for r in acc).items())),
                  "per_file": dict(sorted(collections.Counter(r.source for r in acc).items()))},
        "repeats": reps,
        "failure_modes_top": {s: [{k: m[k] for k in ("system", "count", "share", "title", "_units", "_conditions")}
                                  for m in modes if m["equip_id"] == s][:10] for s in {m["equip_id"] for m in modes}},
        "rejected": [{"rid": r.rid, "why": r.notes[-1] if r.notes else None} for r in reports if r.decision == "reject"],
    }
    wd = work_dir(cfg)
    (wd / "history.jsonl").write_text("".join(json.dumps(h, ensure_ascii=False) + "\n" for h in hist))
    (wd / "failure_modes.json").write_text(json.dumps([{k: v for k, v in m.items() if not k.startswith("_")}
                                                       for m in modes], indent=1, ensure_ascii=False))
    (wd / "registry.json").write_text(json.dumps(reg, indent=1, ensure_ascii=False))
    (wd / "quality.json").write_text(json.dumps(q, indent=1, ensure_ascii=False, default=str))
    (wd / "repeats.json").write_text(json.dumps(reps, indent=1))
    (wd / "report.json").write_text(json.dumps(summary, indent=1, ensure_ascii=False, default=str))
    return {"cfg": cfg, "files": files, "stats": st, "reports": reports, "modes": modes, "history": hist,
            "registry": reg, "quality": q, "summary": summary, "work": wd}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m harvest_pipeline.maint.history")
    sub = ap.add_subparsers(dest="cmd", required=True)
    for name in ("build", "narrate", "compare"):
        s = sub.add_parser(name)
        s.add_argument("corpus")
        s.add_argument("--sources", required=True, help="directory holding the downloaded source files")
        if name == "build":
            s.add_argument("--pack-out", help="write the signed pack here")
            s.add_argument("--harvest", help="harvest-core binary to verify the pack with")
            s.add_argument("--pubkey", help="public key file the pack verifies against")
        if name == "narrate":
            s.add_argument("--call", action="store_true", help="call the model (default: the cache only)")
    a = ap.parse_args(argv)
    res = run(Path(a.corpus), Path(a.sources))
    cfg = res["cfg"]
    if a.cmd == "build":
        out = {"work": str(res["work"]), **{k: res["summary"][k] for k in ("reports_all", "fleet", "repeats")}}
        if a.pack_out:
            out["pack"] = build_pack(cfg, res["files"], res["stats"], res["reports"], res["history"], res["modes"],
                                     Path(a.pack_out), a.harvest, a.pubkey)
            rp = Path(a.pack_out).parent / f"{Path(a.pack_out).name}.registry.json"
            rp.write_text(json.dumps(res["registry"], indent=1, ensure_ascii=False))
            out["registry"] = str(rp)
        print(json.dumps(out, indent=1, default=str))
        return 0
    n = cfg["narrative"]
    from ..backends import HANDLING, handling_scope
    handling = "public"
    for s_ in cfg["sources"]:
        h = s_.get("handling") or "controlled"
        if h not in HANDLING:
            raise SystemExit(f"source {s_['id']}: `handling` must be one of {', '.join(HANDLING)} (got {h!r})")
        handling = "controlled" if h == "controlled" else handling
    sample = sample_reports(res["reports"], int(n["sample"]), int(n["seed"]))
    conds = narrative_conditions(res["reports"])
    read = make_reader(n["author"], work_dir(cfg) / "narrative-cache", offline=not getattr(a, "call", False),
                       ledger_path=work_dir(cfg) / "narrative-ledger.jsonl")
    readings: dict = {}
    b = int(n.get("batch", 10))
    with handling_scope(handling):           # a controlled source's narratives never leave for a hosted model
        for i in range(0, len(sample), b):
            readings.update(read(sample[i:i + b], conds))
    cmp = compare(sample, readings)
    (work_dir(cfg) / "narrative-compare.json").write_text(json.dumps(cmp, indent=1, ensure_ascii=False))
    print(json.dumps({"sample": len(sample), "read": len(readings), "stats": read.stats,
                      **{k: v for k, v in cmp.items() if k != "rows"}}, indent=1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
