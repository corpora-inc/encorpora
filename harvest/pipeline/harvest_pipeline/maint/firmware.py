"""What the vehicle sends when it refuses to arm, read from the firmware source, and how well a pack's
signal patterns match it.

Extraction (`extract`, run where the firmware source is; its result is committed and the build reads
that): every pre-arm and arming failure message the firmware can send. They all go out through the
arming library's check-failed helpers (`check_failed(check, report, fmt, ...)` and
`check_failed(report, fmt, ...)`), which put "PreArm: " (periodic checks) or "Arm: " (an arming
attempt) in front of a printf-style format. A format's `%s` is often a buffer another library filled
("Battery %d %s" <- "below minimum arming voltage"); the buffer is followed by reading the source:

  * writes into the buffer: the snprintf family, strncpy/strcpy, and a helper that receives the buffer
    together with a string literal (`update_check(buflen, buffer, cond, "unhealthy")`);
  * the buffer handed on to another function (followed into every function of that name, the
    caller's own library first);
  * a `%s` argument that is a local buffer (filled by a call the same function makes), a member buffer
    (every write to that member in its library), a `const char *` taken from a getter that returns a
    member or a literal, a conditional between literals, or a literal.

What cannot be followed stays a `%s` (any text). Code for other vehicles (`#if
APM_BUILD_TYPE(APM_BUILD_ArduCopter)`, ...) and for the simulator is left out; feature switches count as
compiled in. Every message records the file and line of each piece it was composed from.

Verification (`verify`): each message's regular form (numbers for %d/%f, names for %s, either prefix)
against the pack's patterns: how many messages match exactly one pattern, several or none, and which
documentation rows match no message the firmware can send (documentation that has gone stale).
"""

from __future__ import annotations

import itertools
import re
from functools import lru_cache
from dataclasses import dataclass, field, replace
from pathlib import Path

HELPERS = ("check_failed",)
PREFIXES = ("PreArm: ", "Arm: ")
_SNPRINTF = re.compile(r"(?:\b(?:hal\.util->|dal\.|AP::\w+\(\)\.)?)\b(?:v?snprintf|hal_snprintf)$")
_COPY = {"strncpy", "strcpy", "strncpy_noterm", "strlcpy", "safe_strncpy"}
_SPEC = re.compile(r"%(?:%|[-+ #0]*(?:\d+|\*)?(?:\.(?:\d+|\*))?(?:hh|h|ll|l|z|j|t|L)?[diouxXeEfgGcsp])")
MAX_VARIANTS = 64


# ---- preprocessing --------------------------------------------------------------------------------
def _vehicle_cond(expr: str, vehicle: str) -> bool | None:
    """True/False when a preprocessor condition only tests the vehicle or the simulator board, else None."""
    e = expr
    e = re.sub(r"APM_BUILD_TYPE\s*\(\s*APM_BUILD_(\w+)\s*\)", lambda m: "1" if m.group(1) == vehicle else "0", e)
    e = re.sub(r"\bAPM_BUILD_COPTER_OR_HELI\b", "1" if vehicle in ("ArduCopter", "Heli") else "0", e)
    e = re.sub(r"CONFIG_HAL_BOARD\s*==\s*HAL_BOARD_SITL", "0", e)
    e = re.sub(r"CONFIG_HAL_BOARD\s*!=\s*HAL_BOARD_SITL", "1", e)
    if "||" not in e and "&&" in e and "(" not in e.replace("defined(", "").replace("APM_BUILD", ""):
        # a conjunction one of whose terms is decided false is false ("defined(X) && <another vehicle>")
        if any(t.strip() == "0" for t in e.split("&&")):
            return False
    e = e.replace("&&", " and ").replace("||", " or ")
    e = re.sub(r"!(?!=)", " not ", e)
    if re.fullmatch(r"[\s01()]*(?:(?:and|or|not)[\s01()]*)*", e) and re.search(r"[01]", e):
        try:
            return bool(eval(e, {"__builtins__": {}}, {}))   # only 0, 1, and, or, not, parentheses
        except Exception:
            return None
    return None


def preprocess(text: str, vehicle: str) -> str:
    """Comment-free source with code for other vehicles and the simulator blanked (line numbers kept)."""
    text = _strip_comments(text)
    out = []
    # one entry per open #if group: (parent active, this branch active, whether an earlier branch was taken:
    # True, False, or None when it could not be decided)
    stack: list[tuple[bool, bool, bool | None]] = []
    for line in text.split("\n"):
        s = line.strip()
        m = re.match(r"#\s*(if|ifdef|ifndef|elif|else|endif)\b(.*)", s)
        if m:
            kw, expr = m.group(1), m.group(2)
            if kw in ("if", "ifdef", "ifndef"):
                parent = all(e[1] for e in stack)
                v = _vehicle_cond(expr, vehicle) if kw == "if" else None
                stack.append((parent, parent and v is not False, v))
            elif kw == "elif" and stack:
                parent, _, taken = stack[-1]
                v = _vehicle_cond(expr, vehicle)
                active = parent and taken is not True and v is not False
                stack[-1] = (parent, active, True if (taken is True or v is True) else
                             (None if (taken is None or v is None) else False))
            elif kw == "else" and stack:
                parent, _, taken = stack[-1]
                stack[-1] = (parent, parent and taken is not True, True)
            elif kw == "endif" and stack:
                stack.pop()
            out.append("")
            continue
        out.append(line if all(e[1] for e in stack) else "")
    return "\n".join(out)


def _strip_comments(text: str) -> str:
    out, i, n = [], 0, len(text)
    while i < n:
        c = text[i]
        if c == '"' or c == "'":
            j = i + 1
            while j < n and text[j] != c:
                j += 2 if text[j] == "\\" else 1
            out.append(text[i:j + 1])
            i = j + 1
        elif text.startswith("//", i):
            j = text.find("\n", i)
            i = n if j < 0 else j
        elif text.startswith("/*", i):
            j = text.find("*/", i + 2)
            seg = text[i:(n if j < 0 else j + 2)]
            out.append("\n" * seg.count("\n"))
            i = n if j < 0 else j + 2
        else:
            out.append(c)
            i += 1
    return "".join(out)


# ---- source model ---------------------------------------------------------------------------------
@dataclass
class Func:
    cls: str
    name: str
    params: list[str]           # parameter names in order
    ptypes: list[str]
    body: str
    file: str
    line: int                   # line of the body's first character
    dir: str
    env: dict = field(default_factory=dict, compare=False, repr=False)   # param -> (caller, argument, offset)
    decl: str = field(default="", compare=False, repr=False)    # the whole function, for a slice of it


@dataclass
class Source:
    funcs: dict[str, list[Func]] = field(default_factory=dict)
    macros: dict[str, str] = field(default_factory=dict)
    files: dict[str, str] = field(default_factory=dict)
    parents: dict[str, set] = field(default_factory=dict)      # class -> its base classes
    _decl: dict = field(default_factory=dict)

    def named(self, name: str, near: str | None = None) -> list[Func]:
        fs = self.funcs.get(name, [])
        if near:
            same = [f for f in fs if f.dir == near]
            if same:
                return same
        return fs

    def is_a(self, cls: str, base: str) -> bool:
        seen, todo = set(), [cls]
        while todo:
            c = todo.pop()
            if c == base:
                return True
            if c in seen:
                continue
            seen.add(c)
            todo += list(self.parents.get(c, ()))
        return False

    def classes(self) -> set:
        if "classes" not in self._decl:
            self._decl["classes"] = {f.cls for fs in self.funcs.values() for f in fs} | set(self.parents)
        return self._decl["classes"]

    def accessor_type(self, name: str) -> str | None:
        """The class an accessor such as AP::baro() returns ('AP_Baro &baro();')."""
        key = ("acc", name)
        if key not in self._decl:
            t = None
            rx = re.compile(r"\b(\w+)\s*[&*]\s*" + re.escape(name) + r"\s*\(\s*(?:void)?\s*\)\s*;")
            for text in self.files.values():
                m = rx.search(text)
                if m and m.group(1) in self.classes():
                    t = m.group(1)
                    break
            self._decl[key] = t
        return self._decl[key]

    def member_type(self, obj: str, near: str) -> str | None:
        """The declared class of a member or global named `obj`, the caller's library first."""
        key = ("mem", obj, near)
        if key not in self._decl:
            rx = re.compile(r"\b(\w+)\s*(?:<[^<>;]*>)?\s*[*&]?\s*(?:const\s*)?[*&]?\s*\b" + re.escape(obj)
                            + r"\s*(?:\[[^\]]*\])*\s*(?:[;={]|\{)")
            found = []
            for rel, text in self.files.items():
                if not rel.endswith(".h"):
                    continue
                for m in rx.finditer(text):
                    if m.group(1) in self.classes():
                        found.append((0 if str(Path(rel).parent) == near else 1, m.group(1)))
            found.sort()
            self._decl[key] = found[0][1] if found else None
        return self._decl[key]


def _match(s: str, i: int, open_: str, close: str) -> int:
    """Index of the bracket closing the one at s[i] (strings skipped)."""
    d, n = 0, len(s)
    while i < n:
        c = s[i]
        if c == '"' or c == "'":
            j = i + 1
            while j < n and s[j] != c:
                j += 2 if s[j] == "\\" else 1
            i = j + 1
            continue
        if c == open_:
            d += 1
        elif c == close:
            d -= 1
            if d == 0:
                return i
        i += 1
    return n - 1


def split_args(s: str) -> list[str]:
    out, d, cur, i, n = [], 0, [], 0, len(s)
    while i < n:
        c = s[i]
        if c == '"' or c == "'":
            j = i + 1
            while j < n and s[j] != c:
                j += 2 if s[j] == "\\" else 1
            cur.append(s[i:j + 1])
            i = j + 1
            continue
        if c in "([{":
            d += 1
        elif c in ")]}":
            d -= 1
        if c == "," and d == 0:
            out.append("".join(cur).strip())
            cur = []
        else:
            cur.append(c)
        i += 1
    if "".join(cur).strip():
        out.append("".join(cur).strip())
    return out


_DEF = re.compile(r"\b(\w+)::(\w+)\s*\(")


def load(root: Path, dirs: tuple[str, ...], vehicle: str) -> Source:
    src = Source()
    for d in dirs:
        for p in sorted((root / d).rglob("*")):
            if p.suffix not in (".cpp", ".h") or any(x in p.parts for x in ("tests", "examples", "SITL", "AP_HAL_SITL")):
                continue
            rel = p.relative_to(root).as_posix()
            text = preprocess(p.read_text(encoding="utf-8", errors="replace"), vehicle)
            src.files[rel] = text
            for m in re.finditer(r'#\s*define\s+(\w+)\s+("(?:[^"\\]|\\.)*")\s*$', text, re.M):
                src.macros[m.group(1)] = _literal(m.group(2))
            for m in _DEF.finditer(text):
                po = m.end() - 1
                pc = _match(text, po, "(", ")")
                rest = text[pc + 1:pc + 120]
                mm = re.match(r"\s*(?:const\s*)?(?:override\s*)?(?:WARN_IF_UNUSED\s*)?\{", rest)
                if not mm:
                    continue
                bo = pc + 1 + mm.end() - 1
                bc = _match(text, bo, "{", "}")
                params = split_args(text[po + 1:pc])
                names = [re.findall(r"(\w+)\s*(?:\[[^\]]*\])?\s*(?:=.*)?$", q)[-1] if re.findall(r"(\w+)\s*(?:\[[^\]]*\])?\s*(?:=.*)?$", q) else ""
                         for q in params]
                f = Func(m.group(1), m.group(2), names, params, text[bo:bc + 1], rel, text.count("\n", 0, bo) + 1,
                         str(Path(rel).parent))
                src.funcs.setdefault(f.name, []).append(f)
            for m in re.finditer(r"\bclass\s+(\w+)\s*(?:final\s*)?:\s*([^{;]+)\{", text):
                for b in re.findall(r"(?:public|protected|private)\s+(?:[\w:]+::)?(\w+)", m.group(2)):
                    src.parents.setdefault(m.group(1), set()).add(b)
    return src


def _literal(tok: str) -> str:
    """A C string literal (possibly several adjacent ones) as text."""
    parts = re.findall(r'"((?:[^"\\]|\\.)*)"', tok)
    s = "".join(parts)
    return re.sub(r"\\(.)", lambda m: {"n": "\n", "t": "\t"}.get(m.group(1), m.group(1)), s)


def _is_literal(arg: str, src: Source) -> str | None:
    a = arg.strip()
    if re.fullmatch(r'(?:"(?:[^"\\]|\\.)*"\s*)+', a):
        return _literal(a)
    if a in src.macros:
        return src.macros[a]
    return None


# ---- following buffers ---------------------------------------------------------------------------
@dataclass(frozen=True)
class Piece:
    text: str          # a template: literal text with printf specifiers
    where: tuple       # (file, line) of each piece it was composed from


@lru_cache(maxsize=4096)
def _calls(body: str) -> tuple:
    return tuple(_iter_calls(body))


def _iter_calls(body: str):
    """(callee name, [args], offset) for every call in a function body."""
    seg = r"[A-Za-z_]\w*(?:\[[^\]\[]*\])?(?:\(\))?"
    for m in re.finditer(r"(?<![\w\].>:])(" + seg + r"(?:(?:->|\.|::)" + seg + r")*)\s*\(", body):
        name = m.group(1)
        if name.split("::")[-1].split("->")[-1].split(".")[-1] in ("if", "for", "while", "switch", "return", "sizeof",
                                                                  "ARRAY_SIZE"):
            continue
        po = m.end() - 1
        pc = _match(body, po, "(", ")")
        yield name, split_args(body[po + 1:pc]), m.start()


def _short(name: str) -> str:
    return re.split(r"->|\.|::", name)[-1]


class Composer:
    def __init__(self, src: Source):
        self.src = src
        self.memo: dict = {}
        self.stack: set = set()

    def _line(self, f: Func, off: int) -> tuple:
        return (f.file, f.line + f.body.count("\n", 0, off))

    def writes(self, f: Func, var: str, depth: int = 0) -> list[Piece]:
        """Templates written into `var` (a buffer parameter or local) by function `f` and what it calls."""
        key = (f.file, f.line, len(f.body), var, tuple(sorted((k, v[1]) for k, v in f.env.items())))
        if key in self.memo:
            return self.memo[key]
        if key in self.stack or depth > 6:
            return []
        self.stack.add(key)
        out: list[Piece] = []
        for name, args, off in _calls(f.body):
            short = _short(name)
            if not args:
                continue
            first = args[0].strip()
            is_fmt = bool(_SNPRINTF.search(name)) or short in ("snprintf", "vsnprintf")
            if is_fmt and _ident(first) == var and len(args) >= 3:
                fmt = _is_literal(args[2], self.src)
                if fmt is not None:
                    out += self.expand(f, fmt, args[3:], off, depth)
                else:                   # a format held in a variable: a local format string, or a stored message
                    for fmt2 in self.formats(f, args[2], off):
                        out += self.expand(f, fmt2, args[3:], off, depth)
                    if not self.formats(f, args[2], off):
                        out += self.value(f, args[2], off, depth)
                continue
            if is_fmt or short in _COPY or re.search(r"printf|str\w*cmp|strstr|strlen|memcpy|send_text|SEND_TEXT", short):
                if not (short in _COPY and _ident(first) == var):
                    continue            # the buffer is read here, not written
            if short in _COPY and _ident(first) == var and len(args) >= 2:
                lit = _is_literal(args[1], self.src)
                if lit is not None:
                    out.append(Piece(lit.replace("%", "%%"), (self._line(f, off),)))
                else:
                    out += [Piece(p.text, p.where) for p in self.value(f, args[1], off, depth)]
                continue
            pos = [k for k, a in enumerate(args) if _ident(a) == var]
            if not pos or short in ("memset", "strlen", "check_failed", "send_text", "GCS_SEND_TEXT"):
                continue
            lits = [lit for a in args if (lit := _is_literal(a, self.src)) is not None]
            callees = [g for g in self.callees(f, name) if len(g.params) >= len(args) - 2]
            if lits and not any(self._writes_param(g, pos[0]) for g in callees):
                # a helper given the buffer and a message (update_check(buflen, buffer, cond, "unhealthy"))
                out += [Piece(lit.replace("%", "%%"), (self._line(f, off),)) for lit in lits]
                continue
            for g in callees:
                if pos[0] < len(g.params) and g.params[pos[0]]:
                    bound = replace(g, env={g.params[k]: (f, args[k], off) for k in range(min(len(args), len(g.params)))
                                            if g.params[k]})
                    out += self.writes(bound, g.params[pos[0]], depth + 1)
        self.stack.discard(key)
        self.memo[key] = _dedupe(out)
        return self.memo[key]

    def callees(self, f: Func, name: str) -> list[Func]:
        """The functions a call can reach: by the class of the object it is called on (and its subclasses),
        else the caller's own class, else its library."""
        short = _short(name)
        cands = self.src.funcs.get(short, [])
        if not cands:
            return []
        parts = re.split(r"->|\.", name)
        t = None
        if len(parts) >= 2:
            obj = re.sub(r"\[[^\]]*\]", "", parts[-2]).strip()
            m = re.fullmatch(r"(?:AP::)?(\w+)\(\)", obj)
            if m and obj.startswith("AP::"):
                t = self.src.accessor_type(m.group(1))
            elif m:
                t = self.src.accessor_type(m.group(1))
            elif re.fullmatch(r"\w+", obj):
                d = re.search(r"\b(?:const\s+)?(\w+)\s*[*&]?\s*(?:const\s*)?[*&]?\s*\b" + re.escape(obj) + r"\s*=\s*([^;]+);",
                              f.decl or f.body)
                if d and d.group(1) != "auto" and d.group(1) in self.src.classes():
                    t = d.group(1)
                elif d:
                    rhs = d.group(2).strip()
                    mm = re.match(r"(?:AP::)?(\w+)\(\)$", rhs)
                    mg = re.match(r"(\w+)::get_singleton\(\)", rhs)
                    t = mg.group(1) if mg else (self.src.accessor_type(mm.group(1)) if mm else None)
                if t is None:
                    t = self.src.member_type(obj, f.dir)
            if t is None:
                return []
            return [g for g in cands if self.src.is_a(g.cls, t)]
        own = [g for g in cands if self.src.is_a(f.cls, g.cls) or g.cls == f.cls]
        return own or [g for g in cands if g.dir == f.dir]

    def _writes_param(self, g: Func, k: int) -> bool:
        if k >= len(g.params) or not g.params[k]:
            return False
        p = g.params[k]
        return bool(re.search(r"\b(?:v?snprintf|strncpy\w*|strcpy|strlcpy)\s*\(\s*" + re.escape(p) + r"\b", g.body))

    def value(self, f: Func, arg: str, off: int, depth: int) -> list[Piece]:
        """What a string argument can hold."""
        a = arg.strip()
        lit = _is_literal(a, self.src)
        if lit is not None:
            return [Piece(lit.replace("%", "%%"), (self._line(f, off),))]
        m = re.fullmatch(r"\(?(.+?)\)?\s*\?\s*(.+?)\s*:\s*(.+)", a)
        if m:
            l1, l2 = _is_literal(m.group(2), self.src), _is_literal(m.group(3), self.src)
            if l1 is not None and l2 is not None:
                return [Piece(x.replace("%", "%%"), (self._line(f, off),)) for x in (l1, l2)]
        v = _ident(a)
        if not v:
            # a getter: name() returning a member or a literal
            mm = re.fullmatch(r"((?:[\w\[\]]+(?:->|\.))*\w+)\(\)", a)
            if mm:
                return self._getter(f, mm.group(1), depth)
            return []
        before = f.body[:off]
        # a local buffer filled by a call this function makes before the use
        if re.search(r"\bchar\s+" + re.escape(v) + r"\s*\[", before):
            # the nearest call before the use that can fill the buffer (an earlier fill was reported already)
            fill = None
            for name, args, o in _calls(before):
                short = _short(name)
                if not any(_ident(x) == v for x in args):
                    continue
                if (_SNPRINTF.search(name) or short in _COPY) and _ident(args[0]) != v:
                    continue
                if short in HELPERS or re.search(r"printf|str\w*cmp|strlen|send_text|SEND_TEXT", short) and \
                        not _SNPRINTF.search(name):
                    continue
                fill, fill_name = o, name
            if fill is None:
                return []
            end = _match(before, before.index("(", fill + len(fill_name)), "(", ")") + 1
            return self.writes(Func(f.cls, f.name, [], [], before[fill:end], f.file,
                                    f.line + before.count("\n", 0, fill), f.dir, f.env, f.decl or f.body), v, depth + 1)
        # a local pointer from a getter or a literal
        mm = list(re.finditer(r"\bconst\s+char\s*\*\s*" + re.escape(v) + r"\s*=\s*([^;]+);", before))
        if mm:
            return self.value(f, mm[-1].group(1), off, depth + 1)
        if v in f.params:
            if v in f.env:              # a parameter: what the caller passed
                cf, ca, co = f.env[v]
                return self.value(cf, ca, co, depth + 1)
            return []
        # a member buffer: every write to it in this library
        return self._member(v, f.dir, depth)

    def formats(self, f: Func, arg: str, off: int) -> list[str]:
        """A format string held in a local variable ('const char* msg = "EK3 sources require %s";')."""
        v = _ident(arg)
        if not v:
            return []
        mm = list(re.finditer(r"\bconst\s+char\s*\*\s*(?:const\s+)?" + re.escape(v) + r"\s*=\s*([^;]+);", f.body[:off]))
        lit = _is_literal(mm[-1].group(1), self.src) if mm else None
        return [lit] if lit is not None else []

    def _getter(self, f: Func, name: str, depth: int) -> list[Piece]:
        out = []
        for g in self.callees(f, name):
            for r in re.finditer(r"\breturn\s+([^;]+);", g.body):
                out += self.value(g, r.group(1), r.start(), depth + 1)
        return _dedupe(out)

    def _member(self, var: str, d: str, depth: int) -> list[Piece]:
        out = []
        for fs in self.src.funcs.values():
            for g in fs:
                if g.dir == d and re.search(r"\b" + re.escape(var) + r"\b", g.body) and g.name != "":
                    if re.search(r"(?:snprintf|strncpy\w*|strcpy)\s*\(\s*" + re.escape(var) + r"\b", g.body):
                        out += self.writes(g, var, depth + 1)
        return _dedupe(out)

    def expand(self, f: Func, fmt: str, args: list[str], off: int, depth: int) -> list[Piece]:
        """A format with each %s argument replaced by what it can hold (other specifiers stay)."""
        specs = list(_SPEC.finditer(fmt))
        choices: list[list[Piece]] = []
        k = 0
        for sp in specs:
            if sp.group(0) == "%%":
                continue
            arg = args[k] if k < len(args) else ""
            k += 1
            if sp.group(0).endswith("s"):
                vals = self.value(f, arg, off, depth) if arg else []
                choices.append(vals or [Piece("%s", ())])
            else:
                choices.append([Piece(sp.group(0), ())])
        here = self._line(f, off)
        out = []
        for combo in itertools.islice(itertools.product(*choices), MAX_VARIANTS):
            text, pos, j = [], 0, 0
            where = [here]
            for sp in specs:
                text.append(fmt[pos:sp.start()])
                if sp.group(0) == "%%":
                    text.append("%%")
                else:
                    text.append(combo[j].text)
                    where += list(combo[j].where)
                    j += 1
                pos = sp.end()
            text.append(fmt[pos:])
            out.append(Piece("".join(text), tuple(where)))
        return out


def _ident(a: str) -> str | None:
    a = re.sub(r"^\s*\(\s*(?:const\s+)?[\w:]+\s*\*?\s*\)\s*", "", a or "")     # a C cast: (uint8_t*)buffer
    m = re.fullmatch(r"\s*&?\s*([A-Za-z_]\w*)\s*(?:\[\s*0\s*\])?\s*", a or "")
    return m.group(1) if m else None


def _dedupe(ps: list[Piece]) -> list[Piece]:
    seen, out = set(), []
    for p in ps:
        if p.text not in seen:
            seen.add(p.text)
            out.append(p)
    return out


def status_texts(root: Path, vehicle: str = "Rover", vehicle_dir: str = "Rover", src: Source | None = None) -> list[dict]:
    """Every other status text format the firmware sends (GCS_SEND_TEXT, send_text): [{format, sources}]."""
    src = src or load(root, (vehicle_dir, "libraries"), vehicle)
    out: dict[str, dict] = {}
    for fs in src.funcs.values():
        for f in fs:
            for name, args, off in _calls(f.body):
                if _short(name) not in ("GCS_SEND_TEXT", "send_text", "send_textv") or len(args) < 2:
                    continue
                lit = _is_literal(args[1], src)
                if lit is None:
                    continue
                rec = out.setdefault(lit, {"format": lit, "sources": []})
                loc = f"{f.file}:{f.line + f.body.count(chr(10), 0, off)}"
                if loc not in rec["sources"]:
                    rec["sources"].append(loc)
    return sorted(out.values(), key=lambda r: r["format"].lower())


def extract(root: Path, vehicle: str = "Rover", vehicle_dir: str = "Rover") -> list[dict]:
    """Every arming failure message the firmware can send: [{format, helper, kind, sources: [file:line]}]."""
    src = load(root, (vehicle_dir, "libraries"), vehicle)
    comp = Composer(src)
    out: dict[str, dict] = {}
    for fs in src.funcs.values():
        for f in fs:
            if not (f.dir == vehicle_dir or f.dir.startswith("libraries/AP_Arming")):
                continue
            for name, args, off in _calls(f.body):
                if _short(name) not in HELPERS or name.startswith("void"):
                    continue
                k = next((i for i, a in enumerate(args) if _is_literal(a, src) is not None), None)
                if k is None:
                    continue
                helper = "check_failed(check, report, fmt, ...)" if k == 2 else "check_failed(report, fmt, ...)"
                for p in comp.expand(f, _is_literal(args[k], src), args[k + 1:], off, 0):
                    rec = out.setdefault(p.text, {"format": p.text, "helper": helper, "sources": []})
                    for w in p.where:
                        loc = f"{w[0]}:{w[1]}"
                        if loc not in rec["sources"]:
                            rec["sources"].append(loc)
    return sorted(out.values(), key=lambda r: r["format"].lower())


# ---- regular forms and scoring --------------------------------------------------------------------
_META = set("\\.^$|?*+()[]{}")


def _esc(s: str) -> str:
    """Literal text for the core's regex engine: only the metacharacters escaped, whitespace flexible."""
    out = "".join("\\" + ch if ch in _META else ch for ch in s)
    return re.sub(r"\s+", r"\\s+", out)


def format_body(fmt: str) -> str:
    """A format as a regex: numbers for numeric specifiers, any text for %s."""
    out, pos = [], 0
    for sp in _SPEC.finditer(fmt):
        out.append(_esc(fmt[pos:sp.start()]))
        t = sp.group(0)
        if t == "%%":
            out.append("%")
        elif t[-1] in "diu":
            out.append(r"-?\d+")
        elif t[-1] in "xX":
            out.append(r"[0-9a-fA-F]+")
        elif t[-1] in "eEfgG":
            out.append(r"-?(?:\d+(?:\.\d*)?|\.\d+|nan|inf)")
        elif t[-1] == "c":
            out.append(".")
        else:
            out.append(r".+?")
        pos = sp.end()
    out.append(_esc(fmt[pos:]))
    return "".join(out)


def regular_form(fmt: str) -> str:
    """What the vehicle sends for a format, with either tag the arming helpers put in front."""
    return r"^\s*(?:PreArm|Arm):\s*" + format_body(fmt) + r"\s*$"


def sample(fmt: str) -> str:
    """One string the vehicle could send for a format: numbers filled, names as a placeholder word."""
    def fill(m):
        t = m.group(0)
        if t == "%%":
            return "%"
        if t[-1] in "diu":
            return "2"
        if t[-1] in "xX":
            return "1f"
        if t[-1] in "eEfgG":
            return "4.5"
        if t[-1] == "c":
            return "A"
        return "Xyz"
    return "PreArm: " + _SPEC.sub(fill, fmt)


def opaque(fmt: str) -> bool:
    """A message whose text the source does not show (a buffer that could not be followed: "%s", "Mount: %s"):
    it says nothing a pattern could be checked against, so it is counted apart and never scored."""
    body = re.sub(r"^[A-Za-z][\w]*: (?=\S)", "", fmt)
    return len(re.sub(r"[^A-Za-z]", "", _SPEC.sub("", body))) < 4


def verify(messages: list[dict], patterns: list[dict], doc_examples: dict[str, list[str]]) -> dict:
    """messages: the extraction; patterns: [{pattern, title}]; doc_examples: {title: strings the documentation's
    own message gives (its table form and the instance form)}.

    A firmware message is scored by the strings it can produce, each in both forms the vehicle sends it
    ("PreArm: ..." while disarmed, "Arm: ..." on an arming attempt): the documentation's examples its regular
    form accepts (so a %s takes the names the documentation prints), else one filled sample.
    exactly_one: every such string matches exactly one pattern; several: some string matches two or more;
    partial: some strings match one pattern and others none (typically the "Arm:" form); none: no string
    matches any. A documentation row is stale when no firmware message produces one of its examples and none
    of a message's strings matches its pattern."""
    comp = []
    for p in patterns:
        try:
            comp.append((re.compile(p["pattern"][3:] if p["pattern"].startswith("re:") else re.escape(p["pattern"]),
                                    re.I), p))
        except re.error:
            continue
    opaque_n = sum(1 for m in messages if opaque(m["format"]))
    messages = [m for m in messages if not opaque(m["format"])]
    fw = [(m, re.compile(regular_form(m["format"]), re.I)) for m in messages]
    out: dict[str, list] = {"one": [], "several": [], "partial": [], "none": []}
    produced_by: dict[str, list[str]] = {}
    for m, rx in fw:
        strings = []
        for title, exs in doc_examples.items():
            for ex in exs:
                if rx.match(ex.strip()):
                    body = re.sub(r"^\s*(?:PreArm|Arm)\s*:\s*", "", ex.strip())
                    strings += [f"PreArm: {body}", f"Arm: {body}"]
                    if m["format"] not in produced_by.get(title, []):
                        produced_by.setdefault(title, []).append(m["format"])
        if not strings:
            strings = [sample(m["format"]), "Arm: " + sample(m["format"])[len("PreArm: "):]]
        strings = list(dict.fromkeys(strings))
        hits = [[p["title"] for c, p in comp if c.match(s)] for s in strings]
        for h in hits:              # a documentation row whose pattern takes what this message sends is not stale
            for t in h:
                if t in doc_examples and m["format"] not in produced_by.get(t, []):
                    produced_by.setdefault(t, []).append(m["format"])
        rec = {"format": m["format"], "strings": strings[:4], "patterns": sorted({t for h in hits for t in h})[:6]}
        if any(len(h) > 1 for h in hits):
            out["several"].append(rec)
        elif all(len(h) == 1 for h in hits):
            out["one"].append(rec)
        elif any(hits):
            out["partial"].append(rec)
        else:
            out["none"].append(rec)
    stale = sorted(t for t in doc_examples if t not in produced_by)
    n = len(messages) or 1
    return {"messages": len(messages), "opaque": opaque_n, "exactly_one": len(out["one"]),
            "several": len(out["several"]), "partial": len(out["partial"]), "none": len(out["none"]),
            "exactly_one_rate": round(len(out["one"]) / n, 4), "several_rate": round(len(out["several"]) / n, 4),
            "partial_rate": round(len(out["partial"]) / n, 4), "none_rate": round(len(out["none"]) / n, 4),
            "doc_rows": len(doc_examples), "doc_rows_stale": len(stale), "stale": stale, "ambiguous": out["several"],
            "partial_list": out["partial"], "unmatched": out["none"], "produced_by": produced_by}


# ---- the committed extraction -------------------------------------------------------------------
REPO_URL = "https://github.com/ArduPilot/ardupilot"


def write(corpus_path: str, root: str, out_rel: str | None = None) -> dict:
    """Extract from a firmware checkout into the corpus's committed file (`maint.firmware.messages`), and record
    the checkout (tag, commit) and every source file a message came from (URL at the commit, bytes, SHA-256)
    in the corpus's sources lock under `firmware`."""
    import datetime as dt
    import hashlib
    import json
    import subprocess
    from ..corpus import load_corpus
    from ..fetch import load_lock, save_lock
    c = load_corpus(corpus_path)
    m = (c.raw.get("maint") or {}).get("firmware") or {}
    vehicle, vdir = m.get("vehicle", "Rover"), m.get("vehicle_dir", "Rover")
    rootp = Path(root).expanduser().resolve()
    git = lambda *a: subprocess.run(["git", "-C", str(rootp), *a], capture_output=True, text=True).stdout.strip()  # noqa: E731
    commit = git("rev-parse", "HEAD")
    tags = [t for t in git("tag", "--points-at", "HEAD").split() if t.startswith(f"{vehicle}-")]
    src = load(rootp, (vdir, "libraries"), vehicle)
    msgs = extract(rootp, vehicle, vdir)
    sts = status_texts(rootp, vehicle, vdir, src)
    files = sorted({s.split(":")[0] for r in msgs for s in r["sources"]})
    now = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
    out = {"source": REPO_URL, "tag": tags[0] if tags else None, "commit": commit, "vehicle": vehicle,
           "license_note": "Message strings only, quoted as facts about what the vehicle sends; no firmware code. "
                           "The firmware is GPL-3.0-or-later.",
           "helpers": list(HELPERS), "prefixes": list(PREFIXES), "messages": msgs,
           "status_texts": [r["format"] for r in sts]}
    dest = c.dir / (out_rel or m.get("messages", "firmware/messages.json"))
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n")
    lock = load_lock(c)
    prev = lock.get("firmware") or {}
    recs = {}
    for f in files:
        data = (rootp / f).read_bytes()
        sha = hashlib.sha256(data).hexdigest()
        old = (prev.get("files") or {}).get(f) or {}
        recs[f] = {"url": f"{REPO_URL}/blob/{commit}/{f}", "bytes": len(data), "sha256": sha,
                   "retrieved_at": old.get("retrieved_at") if old.get("sha256") == sha else now}
    lock["firmware"] = {"repository": REPO_URL, "tag": out["tag"], "commit": commit, "license": "GPL-3.0-or-later",
                        "use": "read only: message strings verified against the pack's signal patterns",
                        "extraction": dest.relative_to(c.dir).as_posix(), "files": recs}
    save_lock(c, lock)
    return {"messages": len(msgs), "status_texts": len(sts), "files": len(files), "tag": out["tag"], "commit": commit}


if __name__ == "__main__":       # python -m harvest_pipeline.maint.firmware CORPUS.yaml FIRMWARE_CHECKOUT
    import json as _json
    import sys as _sys
    print(_json.dumps(write(_sys.argv[1], _sys.argv[2]), indent=1))
