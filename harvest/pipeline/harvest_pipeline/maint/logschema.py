"""A log source's house style, induced from the source itself and checked on all of it.

No shop's spelling is a default here. For a CSV export with `columns: auto`, each typed role is the
column that parses best over every row:
  date   the share of cells one date format reads (formats tried per column, the best kept, so
         7/2/24 and 2/7/24 are read the same way throughout a file);
  unit   the share of cells naming a fleet unit (registry labels, spelling-insensitive);
  hours  the share of plain numbers in a plausible hour-meter range;
  part   the share of cells holding a catalog part number (dashes optional);
text roles (what was wrong, what was done) by the header's words, else the longest free-text
columns. A role whose best column parses under `min_parse` is left out and reported; a source
whose unit or date cannot be found is refused (`SourceNotUnderstood`), never ingested as noise.
For free text, an entry is a line or block that names a fleet unit; its date is the date it prints,
else the nearest dated heading above it, else "Day N" counted from the first date the file prints.

What real exports taught (a public multi-fleet file of 76 columns and 430 000 records):
  * header words are matched against the header's own words (camelCase and punctuation split), never
    as substrings ("by" is not in "standby"); a header that also names another role's object
    ("PartLocation", "PartSerialNumber") describes that object, not the record;
  * placeholders ("UNKNOWN", "NA", "NONE", "NSN", "NOT REPORTED") are missing values, not data;
  * a number column is an hour meter only when its values vary in width and rarely repeat: a
    fixed-width or zero-padded column of few distinct values is a code (a system code, an office
    number); a header that counts ("cycles", "landings", "starts") is a counter, not an hour meter;
  * an open fleet (no registry, or a registry that covers only a small share of a mixed file): the
    unit is the identifier-shaped column whose values recur (one value per unit, many records each),
    pure-number identifiers ranked below lettered ones (they collide across fleets); a second name for
    the unit is a column whose value is constant for each unit;
  * an open parts catalog: the part number is the column the header calls a part number whose cells
    are part-number shaped;
  * label roles (station, technician, make, model) need label-shaped values: short, lettered, recurring;
  * two date columns that parse equally well: the event's date is the one that comes first in most
    records (a report or entry follows the event it records); the other is reported as `date_entered`.
"""

from __future__ import annotations

import collections
import datetime as dt
import re

DATE_FORMATS = ["%Y-%m-%d", "%Y-%m-%dT%H:%M", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%dT%H:%M:%S%z", "%Y-%m-%dT%H:%M%z",
                "%Y-%m-%dT%H:%M:%S.%f", "%Y-%m-%dT%H:%M:%S.%f%z",
                "%Y-%m-%d %H:%M", "%m/%d/%Y", "%m/%d/%y", "%d.%m.%y",
                "%d/%m/%Y", "%d/%m/%y", "%d%b%y", "%d%b%Y", "%d %b %y", "%d %b %Y", "%d %B %Y", "%d-%b-%y",
                "%d-%b-%Y", "%Y/%m/%d", "%b %d, %Y", "%B %d, %Y", "%d.%m.%Y"]
_DATE_TOKEN = re.compile(r"\b(\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?|\d{1,2}/\d{1,2}/\d{2,4}|\d{1,2}[A-Za-z]{3}\d{2,4}"
                         r"|\d{1,2} [A-Z][a-z]{2,8} \d{2,4}|\d{1,2}-[A-Za-z]{3}-\d{2,4}|\d{4}/\d{2}/\d{2}"
                         r"|[A-Z][a-z]{2,8} \d{1,2}, \d{4}|\d{1,2}\.\d{1,2}\.\d{2,4})\b")
TEXT_ROLES = {"symptom": ("complaint", "write-up", "writeup", "symptom", "problem", "trouble", "defect", "fault",
                          "discrepancy", "reported"),
              "action": ("action", "fix", "repair", "work done", "corrective", "done", "resolution", "rect",
                         "rectif"),
              "station": ("stn", "station", "site", "base", "location"),
              "tech": ("tech", "mech", "mechanic", "technician", "by", "repairer")}
# label roles: a short name that recurs (who, where, what kind of equipment); found by the header's words
# and kept only when the values are label-shaped
LABEL_ROLES = {"station": TEXT_ROLES["station"], "tech": TEXT_ROLES["tech"],
               "make": ("make", "manufacturer", "mfr", "mfg", "brand"),
               "model": ("model", "variant", "series")}
# placeholders written where a value is missing (compared as norm_label)
NULL_LABELS = {"", "na", "nan", "none", "null", "nil", "unknown", "unk", "unkn", "nsn", "notreported",
               "notentered", "notknown", "notavailable", "tbd", "noserial", "nopn", "nopartnumber"}
# header words of a classification: such a column names a kind of thing, not one unit
KIND_WORDS = ("code", "type", "class", "category", "status", "kind")
# header words of a counter (not an hour meter)
COUNT_WORDS = ("cycle", "cycles", "landing", "landings", "start", "starts", "count")


class SourceNotUnderstood(SystemExit):
    pass


def norm_label(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())


def is_null(cell: str | None) -> bool:
    """A missing value: empty, or a placeholder ("UNKNOWN", "N/A", "NONE", "NSN", "NOT REPORTED")."""
    return norm_label(cell or "") in NULL_LABELS


def header_tokens(h: str) -> list[str]:
    """A header's words: camelCase, digits and punctuation split ("RegistryNNumber" -> registry n number)."""
    return [t.lower() for t in re.findall(r"[A-Z]+(?=[A-Z][a-z])|[A-Z]?[a-z]+|[A-Z]+|\d+", h or "")]


def header_has(h: str, words) -> bool:
    """Any of `words` among the header's words: a word of several words ("work done", "p/n") as a run; a
    word of three letters or more also as the start or end of a run-together word ("HOURMETER", "ENGHOURS");
    shorter words only whole ("by", "sn", "hr")."""
    toks = header_tokens(h)
    for w in words:
        wt = header_tokens(w)
        if not wt:
            continue
        if len(wt) > 1:
            if any(toks[k:k + len(wt)] == wt for k in range(len(toks) - len(wt) + 1)):
                return True
            continue
        w0 = wt[0]
        for t in toks:
            if t == w0 or (len(w0) >= 3 and len(t) > len(w0) and (t.startswith(w0) or t.endswith(w0))):
                return True
    return False


def parse_date(raw: str | None, fmt: str | None = None) -> dt.date | None:
    if not raw:
        return None
    s = " ".join(str(raw).split())
    for f in ([fmt] if fmt else []) + DATE_FORMATS:
        try:
            return dt.datetime.strptime(s, f).date()
        except ValueError:
            continue
    m = _DATE_TOKEN.search(s)
    if m and m.group(0) != s:
        return parse_date(m.group(0), fmt)
    return None


def _parses(c: str, f: str) -> bool:
    try:
        dt.datetime.strptime(" ".join(c.split()), f)
        return True
    except ValueError:
        return False


def best_date_format(cells: list[str], sample: int = 400) -> tuple[str | None, float]:
    """The format that reads the most cells, and the share it reads. Formats are ranked on an evenly
    spaced sample (a large file has hundreds of thousands of cells per column); the winner is then
    counted on every cell. A column the sample shows is no date (under a fifth read) is not counted."""
    vals = [c for c in cells if c and c.strip()]
    if not vals:
        return None, 0.0
    step = max(1, len(vals) // sample)
    probe = vals[::step]
    best, rate = None, 0.0
    for f in DATE_FORMATS:
        ok = sum(1 for c in probe if _parses(c, f))
        if ok / len(probe) > rate:
            best, rate = f, ok / len(probe)
    if best is None or len(probe) == len(vals) or rate < 0.2:
        return best, rate
    return best, sum(1 for c in vals if _parses(c, best)) / len(vals)


def unit_index(assets: dict) -> dict[str, str]:
    """Spelling-insensitive labels -> asset id; a label two assets share is dropped (ambiguous)."""
    seen: dict[str, set] = {}
    for aid, a in assets.items():
        n = re.sub(r"^\D*", "", aid)
        for lbl in {aid, a.get("serial"), a.get("name"), n, n.lstrip("0")}:
            if lbl:
                seen.setdefault(norm_label(str(lbl)), set()).add(aid)
    return {k: next(iter(v)) for k, v in seen.items() if len(v) == 1 and len(k) >= 2}


def units_in(text: str, index: dict[str, str]) -> list[tuple[str, str]]:
    """(as written, asset id) for each fleet unit a text names, in order. A bare number next to an
    hour word is a meter reading, not a unit."""
    out = []
    t = text or ""
    for m in re.finditer(r"(?<![\w-])\S{0,4}?[A-Za-z]{0,4}[-\s#]?\d{2,6}\b", t):
        tok = m.group(0).strip()
        if tok.isdigit() and (len(tok) < 3 or t[max(0, m.start() - 1):m.start()] in (":", "/", ".")
                              or t[m.end():m.end() + 1] in (":", "/")):
            continue                          # a bare short number, or part of a time or a date, is no unit id
        if re.match(rf"^{_HOUR_WORDS}\b", tok, re.I):
            continue                          # "HRS 1050": a meter reading, not a unit
        aid = index.get(norm_label(tok))
        prefix = re.sub(r"[\s\-#]*\d+$", "", tok)
        if not aid and prefix and re.search(r"[A-Za-z]", prefix) and re.search(r"[^A-Za-z0-9\s\-#]", prefix):
            # an id whose letters OCR or a pen damaged ("¢V-212"): its number, when that names one unit; an
            # ordinary word before a number ("shift 23") is not an id
            digits = re.sub(r"\D", "", tok)
            aid = index.get(digits) if len(digits) >= 3 else None
        if not aid:
            continue
        if tok.isdigit() and re.match(rf"\s*{_HOUR_WORDS}\b", t[m.end():], re.I):
            continue
        if tok.isdigit() and re.search(rf"\b{_HOUR_WORDS}\s*(?:read|reads|reading|at|was|=|:)?\s*$", t[:m.start()], re.I):
            continue
        out.append((tok, aid))
    return out


def part_index(parts: dict) -> dict[str, str]:
    return {norm_label(p): p for p in parts}


def parts_in(text: str, pindex: dict[str, str]) -> list[str]:
    out = []
    for m in re.finditer(r"[A-Za-z0-9][A-Za-z0-9\-]{3,}[A-Za-z0-9]", text or ""):
        p = pindex.get(norm_label(m.group(0)))
        if p and p not in out:
            out.append(p)
    return out


_HOUR_WORDS = r"(?:hrs?|hours?|h|meter|hour meter|hm|hobbs)"
_HOURS = [re.compile(rf"(\d[\d,]*(?:\.\d+)?)\s*{_HOUR_WORDS}\b", re.I),
          re.compile(rf"\b{_HOUR_WORDS}\s*(?:read|reads|reading|at|was|=|:)?\s*(\d[\d,]*(?:\.\d+)?)", re.I)]


def hours_in(text: str) -> str | None:
    for rx in _HOURS:
        m = rx.search(text or "")
        if m:
            return m.group(1)
    return None


ROLE_WORDS = {"date": ("date", "opened", "raised", "time", "when", "dt"),
              "hours": ("hr", "hrs", "hour", "meter", "hobbs", "tach", "reading", "running"),
              "unit": ("unit", "asset", "equip", "fleet", "tail", "serial", "s/n", "sn", "bumper", "registry",
                       "registration", "regn"),
              "part": ("part", "p/n", "pn")}
SERIAL_WORDS = ("serial", "s/n", "sn")
_NUM = re.compile(r"\d[\d,]*(?:\.\d+)?h?")
_ID = re.compile(r"[A-Za-z0-9#][A-Za-z0-9#\-/ ]{0,15}")
_PN = re.compile(r"[A-Za-z0-9][A-Za-z0-9\-./]{2,29}")


def _column_stats(cells: list[str], total: int) -> dict:
    """Shape of one column over every record: filled share (placeholders are missing), numbers and whether
    they read as a meter or a code, identifier, part-number and label shapes."""
    filled = [c for c in cells if not is_null(c)]
    nf = len(filled)
    nums = [c for c in filled if _NUM.fullmatch(c)]
    distinct = len(set(filled))
    recurs = nf < 20 or distinct <= 0.8 * nf                # a unit (or label) value is written on several records
    widths = collections.Counter(len(c.replace(",", "").split(".")[0].rstrip("h")) for c in nums)
    numeric = len(nums) >= 20 and len(nums) >= 0.9 * nf
    fixed = numeric and widths.most_common(1)[0][1] >= 0.9 * len(nums)
    padded = numeric and sum(1 for c in nums if len(c) > 1 and c.startswith("0") and "." not in c) >= 0.1 * len(nums)
    # a code repeats its few values; a meter written with leading zeros ("00300") does not
    code = numeric and ((fixed and len(set(nums)) <= 0.05 * len(nums)) or (padded and len(set(nums)) <= 0.5 * len(nums)))
    clock = bool(nums) and all(re.fullmatch(r"[0-2]\d[0-5]\d", c) for c in nums)     # "2345": a time of day
    big = bool(nums) and max(float(c.replace(",", "").rstrip("h")) for c in nums) >= 50
    meter = bool(nums) and not clock and not code and big
    ids = [c for c in filled if _ID.fullmatch(c) and re.search(r"\d", c) and len(c.split()) <= 2]
    pns = [c for c in filled if _PN.fullmatch(c) and re.search(r"\d", c)]
    lettered = [c for c in filled if re.search(r"[A-Za-z]", c)]
    lens = sorted(len(c) for c in filled)
    return {"filled": nf / total, "nf": nf, "distinct": distinct, "recurs": recurs, "code": code, "fixed": fixed,
            "hours": len(nums) / total if meter else 0.0,
            "meter_column": meter and len(nums) >= 0.9 * nf,
            "id": len(ids) / total, "id_digits": (sum(1 for c in ids if c.isdigit()) / len(ids)) if ids else 0.0,
            "pn": len(pns) / total,
            # a label (who, where, what kind) is written on a fair share of records, is short, and recurs
            # (single letters, "L" or "R", are flags)
            "label": nf >= 0.1 * total and 2 <= lens[len(lens) // 2] <= 40 and (nf < 20 or distinct <= 0.5 * nf),
            "lettered": len(lettered) >= 0.5 * nf if nf else False,
            "len": sum(len(c) for c in filled) / (nf or 1)}


def _first_word_is(h: str, words) -> bool:
    toks = header_tokens(h)
    return bool(toks) and header_has(toks[0], words)


def _constant_per_unit(rows: list[dict], unit_col: str, alt: str) -> float:
    """Share of units whose records carry one value of `alt` (another name for the unit is constant per unit)."""
    seen: dict = {}
    for r in rows:
        u, a = (r.get(unit_col) or "").strip(), (r.get(alt) or "").strip()
        if not is_null(u) and not is_null(a):
            seen.setdefault(u, set()).add(a)
    return sum(1 for v in seen.values() if len(v) == 1) / len(seen) if seen else 0.0


def _varies_per_unit(rows: list[dict], unit_col: str, col: str) -> float | None:
    """Share of units with several records whose value of `col` differs between them (a meter reading
    changes; a serial number does not). None with fewer than five such units."""
    seen: dict = {}
    for r in rows:
        u, a = (r.get(unit_col) or "").strip(), (r.get(col) or "").strip()
        if not is_null(u) and not is_null(a):
            seen.setdefault(u, []).append(a)
    multi = [v for v in seen.values() if len(v) >= 2]
    return sum(1 for v in multi if len(set(v)) > 1) / len(multi) if len(multi) >= 5 else None


def _shared_across_units(rows: list[dict], unit_col: str, col: str) -> float:
    """Share of records whose value of `col` three or more units also carry (a code: one system code on
    many units; an hour reading is one unit's own)."""
    units: dict = {}
    vals = []
    for r in rows:
        u, a = (r.get(unit_col) or "").strip(), (r.get(col) or "").strip()
        if not is_null(u) and not is_null(a):
            units.setdefault(a, set()).add(u)
            vals.append(a)
    return sum(1 for a in vals if len(units[a]) >= 3) / len(vals) if vals else 0.0


def _earlier(rows: list[dict], cols: list[str], fmts: dict) -> str:
    """Of date columns that parse equally well, the one that comes first in most records (the event; a report
    or entry follows it)."""
    wins = collections.Counter()
    for r in rows:
        ds = {}
        for h in cols:
            c = (r.get(h) or "").strip()
            if c and fmts[h]:
                try:
                    ds[h] = dt.datetime.strptime(" ".join(c.split()), fmts[h]).date()
                except ValueError:
                    pass
        if len(ds) == len(cols):
            first = min(ds.values())
            if sum(1 for v in ds.values() if v == first) == 1:
                wins[min(ds, key=ds.get)] += 1
    return max(cols, key=lambda h: (wins[h], -cols.index(h)))


def induce_columns(header: list[str], rows: list[dict], fleet, min_parse: float = 0.6) -> tuple[dict, dict]:
    """Column (or path) map for a source's records, and the report (best column and parse rate per role).
    Every rate is over all records: a column most records leave empty does not read as the role. With a
    registry, the unit is the column naming its units; with none (an open fleet), or one that names units in
    too few records of a mixed file but in this column more than any other, the identifier-shaped column."""
    uidx, pidx = unit_index(fleet.assets), part_index(fleet.parts)
    cols = {h: [(r.get(h) or "").strip() for r in rows] for h in header}
    total = max(len(rows), 1)
    rate = {}
    for h, cells in cols.items():
        st = _column_stats(cells, total)
        filled = [c for c in cells if not is_null(c)]
        fmt, dr = best_date_format(filled)
        st["date"] = (dr * len(filled) / total, fmt)
        st["unit"] = sum(1 for c in filled if norm_label(c) in uidx) / total if uidx else 0.0
        st["part"] = sum(1 for c in filled if parts_in(c, pidx)) / total if pidx else 0.0
        rate[h] = st

    def raw(h, role):
        return rate[h][role][0] if role == "date" else rate[h][role]

    def score(h, role):
        bonus = 0.02 if header_has(h, ROLE_WORDS.get(role, ())) else 0.0     # the header's words break a tie
        if role == "hours" and header_has(h, COUNT_WORDS):
            bonus -= 0.05                                                    # "TotalCycles": a counter
        return raw(h, role) + bonus

    order = {h: k for k, h in enumerate(header)}

    def best_of(role, ok=lambda h: True, key=None, tie: float = 0.0):
        key = key or (lambda h: score(h, role))
        c = [h for h in rate if h not in used and ok(h)]
        if not c:
            return None
        top = max(key(h) for h in c)
        return min((h for h in c if key(h) >= top - tie), key=lambda h: order.get(h, 0))   # a tie: the earlier column

    cmap, rep, used = {}, {}, set()
    # date: the best-parsing column (settled below, once the unit is known, when several parse as well)
    b = best_of("date")
    ties = []
    if b:
        ties = [h for h in rate if h not in used and raw(h, "date") >= min_parse
                and score(h, "date") >= score(b, "date") - 0.02]
        rep["date"] = {"column": b, "parse_rate": round(raw(b, "date"), 3)}
        if raw(b, "date") >= min_parse:
            cmap["date"], cmap["date_format"] = b, rate[b]["date"][1]
            used.add(b)
    # unit
    other_role = ROLE_WORDS["hours"] + ROLE_WORDS["part"] + ROLE_WORDS["date"] + \
        tuple(w for r in ("make", "model", "station", "tech") for w in LABEL_ROLES[r])

    def open_unit_ok(h):
        s = rate[h]
        named = header_has(h, ROLE_WORDS["unit"])
        # a column the header calls a code, type or status, or that reads as a meter, names no unit unless the
        # header says unit, serial, tail ...
        return s["recurs"] and not s["code"] and (named or not (header_has(h, other_role + KIND_WORDS)
                                                                or s["meter_column"]))

    def open_score(h):           # identifier shape; a pure-number id collides across fleets and with meters
        return rate[h]["id"] - 0.05 * rate[h]["id_digits"] + (0.02 if header_has(h, ROLE_WORDS["unit"]) else 0.0)

    b = best_of("unit")
    reg_rate = raw(b, "unit") if b else 0.0
    rep["unit"] = {"column": b, "parse_rate": round(reg_rate, 3)}
    open_mode = False
    if b and reg_rate >= min_parse and uidx:
        cmap["unit"] = b
        used.add(b)
    else:
        o = best_of("unit", open_unit_ok, open_score, tie=0.02)
        hits_o = rate[o]["unit"] * total if o else 0
        hits_b = reg_rate * total
        confirmed = not uidx or (hits_o >= 3 and hits_o >= 0.5 * hits_b)
        if o and rate[o]["id"] >= min_parse and confirmed:
            cmap["unit"], open_mode = o, True
            used.add(o)
            rep["unit"] = {"column": o, "parse_rate": round(rate[o]["id"], 3),
                           "by": "identifier shape (open fleet)" if not uidx else
                           f"identifier shape; the registry names {int(hits_o)} of its records' units"}
    if "unit" in cmap:
        u = cmap["unit"]
        if open_mode:
            def alt_ok(h):
                return open_unit_ok(h) and rate[h]["id"] >= min_parse and \
                    rate[h]["distinct"] >= 0.5 * rate[u]["distinct"] and _constant_per_unit(rows, u, h) >= 0.8
            a = best_of("unit", alt_ok, open_score, tie=0.02)
            if a:
                cmap["unit_alt"] = a
                used.add(a)
                rep["unit_alt"] = {"column": a, "parse_rate": round(rate[a]["id"], 3), "by": "constant per unit"}
        else:
            a = best_of("unit")
            rep["unit_alt"] = {"column": a, "parse_rate": round(raw(a, "unit"), 3) if a else 0.0}
            if a and raw(a, "unit") >= min_parse:
                cmap["unit_alt"] = a
                used.add(a)
    # date, when several columns parse as well: a date the unit's records all share (in service, purchased) is
    # the unit's, not the event's; of the others, the event's is the earliest (a report or entry follows it)
    if len(ties) > 1 and "date" in cmap:
        u = cmap.get("unit")
        vs = {h: _varies_per_unit(rows, u, h) for h in ties} if u else {}
        # unless the records show which dates change within a unit, the best-parsing column stands
        per_event = [] if not vs or any(v is None for v in vs.values()) else [h for h in ties if vs[h] >= 0.3]
        if len(per_event) > 1:
            b2 = _earlier(rows, per_event, {h: rate[h]["date"][1] for h in per_event})
        elif per_event:
            b2 = per_event[0]
        else:
            b2 = cmap["date"]
        if b2 != cmap["date"]:
            used.discard(cmap["date"])
            used.add(b2)
            cmap["date"], cmap["date_format"] = b2, rate[b2]["date"][1]
            rep["date"] = {"column": b2, "parse_rate": round(raw(b2, "date"), 3)}
        later = [h for h in per_event if h != b2]
        if later:
            rep["date_entered"] = {"columns": later, "by": "parses as well; later than the event"}
    # part: catalog part numbers; with no catalog and no registry (an open fleet), the column the header calls a
    # part number, part-number shaped
    if pidx or uidx:
        b = best_of("part")
        rep["part"] = {"column": b, "parse_rate": round(raw(b, "part"), 3) if b else 0.0}
        if b and raw(b, "part") >= 0.05:
            cmap["part"] = b
            used.add(b)
    else:
        b = best_of("part", lambda h: header_has(h, ROLE_WORDS["part"]) and not header_has(h, SERIAL_WORDS)
                    and not header_has(h, ROLE_WORDS["hours"] + COUNT_WORDS + ("time", "since")),
                    lambda h: rate[h]["pn"])
        rep["part"] = {"column": b, "parse_rate": round(rate[b]["pn"], 3) if b else 0.0, "by": "part-number shape"}
        if b and rate[b]["pn"] >= 0.05:
            cmap["part"] = b
            used.add(b)
    # hours: a meter (numbers of varying width), not a code, not a counter, and changing between a unit's
    # records (a serial number is the same on all of them)
    def meter_ok(h):
        if raw(h, "hours") < min_parse or "unit" not in cmap:
            return True
        v = _varies_per_unit(rows, cmap["unit"], h)
        return (v is None or v >= 0.3) and not (rate[h]["fixed"] and _shared_across_units(rows, cmap["unit"], h) > 0.5)
    b = best_of("hours", meter_ok)
    rep["hours"] = {"column": b, "parse_rate": round(raw(b, "hours"), 3) if b else 0.0}
    if b and raw(b, "hours") >= min_parse:
        cmap["hours"] = b
        used.add(b)
    # text and label roles by the header's words; a header that starts with another role's object
    # ("PartLocation", "PartCondition") describes that object
    roles = list(TEXT_ROLES.items()) + [(r, LABEL_ROLES[r]) for r in ("make", "model")]
    for role, words in roles:
        label = role in LABEL_ROLES
        hit = [h for h in header if h not in used and header_has(h, words)
               and not _first_word_is(h, ROLE_WORDS["part"] + SERIAL_WORDS)
               and (not label or (rate[h]["label"] and (role == "tech" or rate[h]["lettered"])))]
        if hit:
            if label:
                pick = max(hit, key=lambda h: rate[h]["filled"])        # the label most records carry
            else:
                pick = max(hit, key=lambda h: rate[h]["len"] * rate[h]["filled"])   # the column that holds the text
            cmap[role] = pick
            used.add(pick)
            rep[role] = {"column": pick, "by": "header words, " + ("label values" if label else "longest text")}
    if "symptom" not in cmap:
        free = sorted((h for h in header if h not in used), key=lambda h: -rate[h]["len"] * rate[h]["filled"])
        if free:
            cmap["symptom"] = free[0]
            used.add(free[0])
            rep["symptom"] = {"column": free[0], "by": "longest free text"}
    for role in ("unit", "date"):
        if role not in cmap:
            raise SourceNotUnderstood(f"no column reads as the {role} (best {rep.get(role)}); refusing this source")
    return cmap, rep


def entries(text: str, uidx: dict[str, str]) -> list[tuple[int, int, str, str | None]]:
    """(char start, char end, entry text, date as printed for it) for each line or block naming a unit."""
    lines, pos = [], 0
    for ln in text.splitlines(keepends=True):
        lines.append((pos, pos + len(ln.rstrip("\n")), ln.rstrip("\n")))
        pos += len(ln)
    first_date = None
    for _, _, ln in lines:
        m = _DATE_TOKEN.search(ln)
        if m and parse_date(m.group(0)):
            first_date = parse_date(m.group(0))
            break
    out, heading_date = [], None
    blocks: list[list[tuple[int, int, str]]] = []
    for st, en, ln in lines:
        if not ln.strip():
            blocks.append([])
            continue
        if not blocks:
            blocks.append([])
        blocks[-1].append((st, en, ln))
    line_mode = any(sum(1 for _, _, ln in b if units_in(ln, uidx)) > 1 for b in blocks)
    units_seen = False
    for b in blocks:
        groups = [[x] for x in b] if line_mode else ([b] if b else [])
        for g in groups:
            body = " ".join(x[2].strip() for x in g)
            m = _DATE_TOKEN.search(body)
            d = m.group(0) if m and parse_date(m.group(0)) else None
            names = units_in(body, uidx)
            if not names:
                if d and len(re.sub(r"[\W\d_]+", " ", body).split()) <= 6:
                    heading_date = d              # a dated heading ("== 10JUL24 NIGHT ==")
                continue
            units_seen = True
            if d is None:
                dm = re.search(r"\bDay\s+(\d{1,3})\b", body)
                if dm and first_date:
                    d = (first_date + dt.timedelta(days=int(dm.group(1)) - 1)).isoformat()
                else:
                    d = heading_date
            out.append((g[0][0], g[-1][1], body, d))
    _ = units_seen
    return out


def date_in(text: str) -> str | None:
    """The first date a free text prints, as written."""
    for m in _DATE_TOKEN.finditer(text or ""):
        if parse_date(m.group(0)):
            return m.group(0)
    return None


def typo_candidates(raw: str, index: dict[str, str]) -> list[str]:
    """Fleet units one slip away from a label no unit has: O for 0, I or l for 1, or two neighbouring
    digits swapped. Returns the distinct units that fit (the caller uses it only when there is one)."""
    t = norm_label(raw)
    if not t:
        return []
    forms = {t, re.sub(r"(?<=\d)o|o(?=\d)", "0", t), re.sub(r"(?<=\d)[il]|[il](?=\d)", "1", t)}
    forms.add(re.sub(r"(?<=\d)[il]|[il](?=\d)", "1", re.sub(r"(?<=\d)o|o(?=\d)", "0", t)))
    if re.match(r"^[a-z]", t):              # a letter prefix written with look-alike digits ("G5" for "GS")
        for k in range(1, len(t)):
            pre = t[:k].replace("5", "s").replace("8", "b").replace("0", "o").replace("1", "i")
            forms.add(pre + t[k:])
    more = set()
    for f in forms:
        for k in range(len(f) - 1):
            if f[k].isdigit() and f[k + 1].isdigit() and f[k] != f[k + 1]:
                more.add(f[:k] + f[k + 1] + f[k] + f[k + 2:])
            if f[k].isdigit() and f[k] == f[k + 1]:
                more.add(f[:k] + f[k + 1:])          # a digit written twice
    hits = {index[f] for f in forms | more if f in index and f != t}
    return sorted(hits)
