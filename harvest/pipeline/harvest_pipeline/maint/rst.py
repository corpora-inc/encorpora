"""reStructuredText (Sphinx documentation sources) -> blocks, as the published page prints them.

A documentation site built with Sphinx from a repository of `.rst` files is read from its sources, not
from the rendered HTML: the source says what the page structure is (section titles and their levels,
lists and their items, tables and their rows, admonitions and their class) without a renderer's
layout in between. Text is rendered the way the page shows it: roles keep their visible text
(:ref:`accel calibration <common-accelerometer-calibration>` -> "accel calibration"; a bare
:ref:`label` -> the title of the section it names), links keep their text, emphasis and literals keep
their content. Images, videos, raw HTML, tables of contents and comments print no text and are left
out (`dropped` counts them).

Multi-site documentation (one repository, several published sites) keeps shared pages in one folder
and copies each into the sites its header names; `site_pages` and `for_site` apply that rule:

  * a shared page is copied into a site when its `[copywiki destination="a,b"]` names the site, and
    into the default sites when it has no such header;
  * `[site wiki="a,b"]...[/site]` keeps its content only on the sites it names.

Block kinds: heading (level 1 = the page title), para, item (a list item's own text; `list_id`,
`ord` and `enum` say which list and where in it), table (`caption`, `header`, `rows` of cell
texts), literal (a code block, as printed). A block inside an admonition carries its class
(`adm`: warning, caution, danger, note, tip, important, attention, hint, seealso) and the admonition's
number (`adm_id`), so a multi-paragraph admonition stays one guard.
"""

from __future__ import annotations

import csv
import io
import re
from dataclasses import dataclass, field
from pathlib import Path

ADMONITIONS = {"note", "warning", "tip", "caution", "danger", "important", "attention", "hint", "error",
               "seealso", "admonition"}
_SILENT = {"image", "figure", "youtube", "vimeo", "raw", "toctree", "contents", "only", "role", "include",
           "highlight", "index", "meta", "sectionauthor", "tabs", "tab", "group-tab", "code-tab", "rst-class",
           "container"}
_PUNCT = set("=-~`'^\"#*+_:.<>!$%&(),/;?@[\\]{|}")
_BULLET = re.compile(r"^([-*+•])(\s+|$)")
_ENUM = re.compile(r"^(\(?(?:#|\d{1,3}|[a-zA-Z]|[ivxIVX]{1,4})[.)])(\s+|$)")


@dataclass
class Block:
    kind: str                  # heading | para | item | table | literal
    text: str = ""
    level: int = 0
    label: str | None = None   # the `.. _label:` target set just before a heading
    adm: str | None = None     # admonition class the block is printed in
    adm_id: int = 0
    adm_title: str | None = None
    list_id: int = 0
    ord: int = 0
    enum: bool = False
    depth: int = 0
    caption: str | None = None
    header: list[list[str]] = field(default_factory=list)
    rows: list[list[str]] = field(default_factory=list)
    line: int = 0


# ---- sites -------------------------------------------------------------------------------------
_COPY = re.compile(r'\[copywiki.*?destination\="(.*?)".*?\]', re.S)
_SITE = re.compile(r'\[site\s.*?wiki\="(.*?)".*?\](.*?)\[/site\]', re.S)


def copy_targets(text: str, default: tuple[str, ...] = ("copter", "plane", "rover", "sub")) -> set[str]:
    """The sites a shared page is copied into: its `[copywiki destination=...]`, else the default sites."""
    m = _COPY.search(text)
    return {t.strip() for t in m.group(1).split(",")} if m else set(default)


def for_site(text: str, site: str) -> str:
    """A page as one site publishes it: the copy header removed, other sites' content removed."""
    text = re.sub(r"\[copywiki.*?\]", "", text, flags=re.M)
    return _SITE.sub(lambda m: m.group(2) if site in m.group(1) else "", text)


def site_pages(repo: Path, site: str, shared: str = "common") -> dict[str, Path]:
    """{page name: source file} for every page a site publishes: its own and the shared ones copied in."""
    out = {}
    for p in sorted((repo / site / "source" / "docs").glob("*.rst")):
        out[p.stem] = p
    for p in sorted((repo / shared / "source" / "docs").glob("*.rst")):
        if site in copy_targets(p.read_text(encoding="utf-8")):
            out[p.stem] = p
    return out


def labels_in(text: str) -> dict[str, str]:
    """{label: title} for every `.. _label:` directly above a section title (how :ref:`label` renders)."""
    lines = text.split("\n")
    out = {}
    for i, ln in enumerate(lines):
        m = re.match(r"^\.\.\s+_([^:]+):\s*$", ln)
        if not m:
            continue
        j = i + 1
        while j < len(lines) and (not lines[j].strip() or re.match(r"^\.\.\s+_[^:]+:\s*$", lines[j])
                                  or _COPY.match(lines[j].strip())):
            j += 1
        if j + 1 < len(lines):
            a, b = lines[j], lines[j + 1]
            if _is_rule(a) and j + 2 < len(lines) and _is_rule(lines[j + 2]):
                out[m.group(1).lower()] = inline(b.strip(), {})
            elif a.strip() and _is_rule(b) and not _is_rule(a):
                out[m.group(1).lower()] = inline(a.strip(), {})
    return out


# ---- inline markup -----------------------------------------------------------------------------
_ROLE = re.compile(r":(?:[a-zA-Z][\w-]*:)*[a-zA-Z][\w-]*:`((?:[^`\\]|\\.)+)`")
_LINK = re.compile(r"`((?:[^`\\]|\\.)+?)\s*<([^<>`]+)>`__?")
_REF = re.compile(r"`((?:[^`\\]|\\.)+?)`__?(?![\w])")


def inline(s: str, labels: dict[str, str]) -> str:
    """Inline markup -> the text the page shows."""
    def role(m):
        body = m.group(1)
        mm = re.match(r"^(.*?)\s*<([^<>]+)>$", body, re.S)
        if mm and mm.group(1).strip():
            return mm.group(1).strip()
        tgt = (mm.group(2) if mm else body).strip()
        name = m.group(0).split("`", 1)[0]
        if name in (":ref:",):
            t = tgt.split(":", 1)[-1] if ":" in tgt and not tgt.startswith("http") else tgt
            return labels.get(tgt.lower()) or labels.get(t.lower()) or t
        if name in (":doc:",):
            return labels.get(tgt.lower().rsplit("/", 1)[-1]) or tgt.rsplit("/", 1)[-1]
        return tgt
    s = s.replace("\\ ", "\u0000")
    lits: list[str] = []

    def keep(m):                       # literal text is printed as typed (no smart quotes)
        lits.append(m.group(1))
        return f"\u0001{len(lits) - 1}\u0002"
    s = re.sub(r"``(.+?)``", keep, s)
    s = _ROLE.sub(role, s)
    s = _LINK.sub(lambda m: m.group(1), s)
    s = _REF.sub(lambda m: m.group(1), s)
    s = re.sub(r"(?<![\w*])\*\*(?=\S)(.+?)(?<=\S)\*\*(?![\w*])", r"\1", s)
    s = re.sub(r"(?<![\w*])\*(?=\S)([^*]+?)(?<=\S)\*(?![\w*])", r"\1", s)
    s = re.sub(r"(?<![\w|])\|([\w -]+)\|(?![\w|])", r"\1", s)
    s = re.sub(r"\\(.)", r"\1", s)
    s = smart_quotes(s)
    s = re.sub("\u0001(\\d+)\u0002", lambda m: lits[int(m.group(1))], s)
    s = s.replace("\u0000", "")
    return " ".join(s.split())


def smart_quotes(s: str) -> str:
    """Straight quotes as Sphinx prints them by default (its `smartquotes`): ’ inside a word, “ ” and ‘ ’
    opening after a space or a bracket and closing elsewhere."""
    out = []
    for k, ch in enumerate(s):
        prev = s[k - 1] if k else " "
        if ch == '"':
            out.append("“" if prev.isspace() or prev in "([{\u0001-/" else "”")
        elif ch == "'":
            nxt = s[k + 1] if k + 1 < len(s) else " "
            if prev.isalnum() and (nxt.isalnum() or nxt.isspace() or nxt in ".,;:!?)"):
                out.append("’")
            else:
                out.append("‘" if prev.isspace() or prev in "([{\u0001" else "’")
        else:
            out.append(ch)
    return "".join(out)


# ---- block parser ------------------------------------------------------------------------------
def _int(v) -> int:
    try:
        return int(v or 0)
    except ValueError:
        return 0


def _is_rule(line: str) -> bool:
    t = line.rstrip()
    return len(t) >= 3 and len(set(t)) == 1 and t[0] in _PUNCT


def _indent(line: str) -> int:
    return len(line) - len(line.lstrip(" "))


class _Parser:
    def __init__(self, labels: dict[str, str]):
        self.labels = labels
        self.blocks: list[Block] = []
        self.styles: list[tuple[str, bool]] = []
        self.label: str | None = None
        self.list_seq = 0
        self.adm_seq = 0
        self.dropped: dict[str, int] = {}

    def emit(self, b: Block, ctx: dict) -> None:
        b.adm, b.adm_id, b.adm_title = ctx.get("adm"), ctx.get("adm_id", 0), ctx.get("adm_title")
        b.depth = ctx.get("depth", 0)
        self.blocks.append(b)

    def parse(self, lines: list[tuple[int, str]], ctx: dict) -> None:
        i, n = 0, len(lines)
        para: list[tuple[int, str]] = []

        def flush():
            if not para:
                return
            text = " ".join(t.strip() for _, t in para)
            lit = text.endswith("::")
            if lit:
                text = text[:-2].rstrip() + (":" if not text[:-2].rstrip().endswith(("::", ":")) and
                                             not re.search(r"\s::$", " ".join(t for _, t in para)) else "")
            t = inline(text, self.labels)
            if t:
                self.emit(Block("para", t, line=para[0][0]), ctx)
            para.clear()
            return lit

        while i < n:
            ln, line = lines[i]
            s = line.strip()
            if not s:
                lit = flush()
                i += 1
                if lit:
                    i = self._literal(lines, i, ctx)
                continue
            # a section title: over- and underlined, or underlined
            if not para and i + 2 < n and _is_rule(line) and lines[i + 1][1].strip() and _is_rule(lines[i + 2][1]) \
                    and lines[i + 2][1].strip()[0] == s[0]:
                self._heading(lines[i + 1][1].strip(), (s[0], True), ln, ctx)
                i += 3
                continue
            if i + 1 < n and _is_rule(lines[i + 1][1]) and not _is_rule(line) and not para \
                    and len(lines[i + 1][1].strip()) >= min(len(s), 3) and _indent(line) == _indent(lines[i + 1][1]) \
                    and not _BULLET.match(s) and not s.startswith(".. "):
                self._heading(s, (lines[i + 1][1].strip()[0], False), ln, ctx)
                i += 2
                continue
            if _is_rule(line) and not para:          # a transition or a stray rule
                i += 1
                continue
            if s.startswith(".. ") or s == "..":
                flush()
                i = self._explicit(lines, i, ctx)
                continue
            if re.match(r"^\+[-=+]+\+$", s) and not para:
                flush()
                j = i
                while j < n and lines[j][1].strip()[:1] in ("+", "|"):
                    j += 1
                self._grid([t for _, t in lines[i:j]], ln, ctx, None)
                i = j
                continue
            if re.match(r"^=+( +=+)+$", s) and not para:
                flush()
                i = self._simple(lines, i, ctx, None)
                continue
            if (_BULLET.match(s) or _ENUM.match(s)) and not para:
                i = self._list(lines, i, ctx)
                continue
            base = _indent(lines[i][1])
            if para and base > _indent(para[0][1]) and not para[-1][1].rstrip().endswith("::"):
                # a definition: the term above, its definition indented below
                term = para[:]
                para.clear()
                para.extend(term)
                flush()
                j = i
                while j < n and (not lines[j][1].strip() or _indent(lines[j][1]) >= base):
                    j += 1
                self.parse(lines[i:j], {**ctx, "depth": ctx.get("depth", 0) + 1})
                i = j
                continue
            if s.startswith("| ") and not para:       # a line block
                self.emit(Block("para", inline(s[2:], self.labels), line=ln), ctx)
                i += 1
                continue
            para.append((ln, line))
            i += 1
        lit = flush()
        if lit:
            pass

    def _heading(self, text: str, style: tuple[str, bool], ln: int, ctx: dict) -> None:
        if style not in self.styles:
            self.styles.append(style)
        self.emit(Block("heading", inline(text, self.labels), level=self.styles.index(style) + 1, label=self.label,
                        line=ln), ctx)
        self.label = None

    def _body(self, lines, i) -> tuple[list[tuple[int, str]], int]:
        """The indented body after an explicit markup line, dedented."""
        n = len(lines)
        base = _indent(lines[i][1])
        j = i + 1
        while j < n and (not lines[j][1].strip() or _indent(lines[j][1]) > base):
            j += 1
        body = lines[i + 1:j]
        while body and not body[-1][1].strip():
            body.pop()
        ind = min((_indent(t) for _, t in body if t.strip()), default=0)
        return [(k, t[ind:]) for k, t in body], j

    def _literal(self, lines, i, ctx) -> int:
        n = len(lines)
        while i < n and not lines[i][1].strip():
            i += 1
        if i >= n:
            return i
        prev_base = _indent(lines[i - 1][1]) if i else 0
        base = _indent(lines[i][1])
        j = i
        while j < n and (not lines[j][1].strip() or _indent(lines[j][1]) >= base):
            j += 1
        text = "\n".join(t[base:] for _, t in lines[i:j]).strip("\n")
        if text and base >= prev_base:
            self.emit(Block("literal", " ".join(text.split()), line=lines[i][0]), ctx)
        return j

    def _explicit(self, lines, i, ctx) -> int:
        ln, line = lines[i]
        s = line.strip()
        m = re.match(r"^\.\.\s+_([^:]+):\s*(\S.*)?$", s)
        if m:                                        # a hyperlink target
            if not m.group(2):
                self.label = m.group(1)
            return i + 1
        m = re.match(r"^\.\.\s+([\w-]+(?::[\w-]+)?)::\s*(.*)$", s)
        body, j = self._body(lines, i)
        if not m:
            return j                                # a comment
        name, arg = m.group(1).lower(), m.group(2).strip()
        opts = {}
        k = 0
        while k < len(body) and re.match(r"^:[\w-]+:", body[k][1]):
            mm = re.match(r"^:([\w-]+):\s*(.*)$", body[k][1])
            opts[mm.group(1)] = mm.group(2)
            k += 1
        content = body[k:]
        if name in ADMONITIONS:
            self.adm_seq += 1
            title = inline(arg, self.labels) if name == "admonition" else None
            sub = {**ctx, "adm": "note" if name == "admonition" else name, "adm_id": self.adm_seq,
                   "adm_title": title}
            first = [(ln, arg)] if arg and name != "admonition" else []
            rest = content
            if first and content and content[0][1].strip():
                # "..  note:: first line" continued on the next indented lines
                para = first + []
                q = 0
                while q < len(content) and content[q][1].strip():
                    para.append(content[q])
                    q += 1
                rest = content[q:]
                self.parse(para + [(ln, "")] + rest, sub)
            else:
                self.parse(first + [(ln, "")] + rest, sub)
            return j
        if name in ("table",):
            cap = inline(arg, self.labels) if arg else None
            t = [x for x in content if x[1].strip()]
            if t and t[0][1].strip().startswith("+"):
                self._grid([x for _, x in content if x.strip()], content[0][0], ctx, cap)
            elif t and re.match(r"^\s*=+( +=+)+\s*$", t[0][1]):
                self._simple(content, next(q for q, x in enumerate(content) if x[1].strip()), ctx, cap)
            return j
        if name == "list-table":
            self._list_table(content, ctx, inline(arg, self.labels) if arg else None, _int(opts.get("header-rows")))
            return j
        if name == "csv-table":
            self._csv_table(content, opts, ctx, inline(arg, self.labels) if arg else None)
            return j
        if name in ("code-block", "code", "sourcecode", "parsed-literal"):
            text = "\n".join(x for _, x in content).strip("\n")
            if text:
                self.emit(Block("literal", " ".join(text.split()), line=ln), ctx)
            return j
        if name in ("rubric",):
            self.emit(Block("para", inline(arg, self.labels), line=ln), ctx)
            return j
        if name == "figure" and content:
            # a figure prints its caption (and legend) under the image
            cap = [x for x in content]
            self.dropped["figure image"] = self.dropped.get("figure image", 0) + 1
            self.parse(cap, ctx)
            return j
        self.dropped[name] = self.dropped.get(name, 0) + 1
        return j

    def _list(self, lines, i, ctx) -> int:
        n = len(lines)
        self.list_seq += 1
        lid = self.list_seq
        base = _indent(lines[i][1])
        first = lines[i][1].strip()
        enum = not _BULLET.match(first)
        k = 0
        while i < n:
            ln, line = lines[i]
            s = line.strip()
            if not s:
                i += 1
                continue
            if _indent(line) != base:
                break
            m = _BULLET.match(s) if not enum else _ENUM.match(s)
            if not m:
                break
            k += 1
            mark_w = base + len(m.group(0)) if m.group(2) else base + len(m.group(1)) + 1
            # the item's own lines: its first line and everything indented past the marker
            j = i + 1
            while j < n and (not lines[j][1].strip() or _indent(lines[j][1]) > base):
                j += 1
            body = [(ln, " " * mark_w + s[len(m.group(0)):])] + lines[i + 1:j]
            while body and not body[-1][1].strip():
                body.pop()
            ind = min((_indent(t) for _, t in body if t.strip()), default=mark_w)
            body = [(q, t[ind:]) for q, t in body]
            # the first paragraph is the item's text; what follows (nested lists, notes) is its content
            q = 0
            while q < len(body) and body[q][1].strip() and not (q and (_BULLET.match(body[q][1].strip()) or
                                                                   _ENUM.match(body[q][1].strip())) and
                                                                    _indent(body[q][1]) == 0) \
                    and not (q and body[q][1].strip().startswith(".. ")):
                q += 1
            text = " ".join(t.strip() for _, t in body[:q])
            lit = text.endswith("::")
            if lit:
                text = text[:-2].rstrip() + ":"
            self.emit(Block("item", inline(text, self.labels), list_id=lid, ord=k, enum=enum, line=ln), ctx)
            rest = body[q:]
            if any(t.strip() for _, t in rest):
                sub = {**ctx, "depth": ctx.get("depth", 0) + 1}
                if lit:
                    q2 = next((z for z, (_, t) in enumerate(rest) if t.strip()), len(rest))
                    self._literal(rest, q2, sub)
                else:
                    self.parse(rest, sub)
            i = j
        return i

    def _table(self, rows: list[list[str]], header_n: int, cap: str | None, ln: int, ctx: dict) -> None:
        rows = [[inline(c, self.labels) for c in r] for r in rows]
        rows = [r for r in rows if any(c for c in r)]
        self.emit(Block("table", caption=cap, header=rows[:header_n], rows=rows[header_n:], line=ln), ctx)

    def _simple(self, lines, i, ctx, cap) -> int:
        """A simple table: '=== ===' borders; the column spans come from the first border."""
        n = len(lines)
        border = lines[i][1]
        off = _indent(border)
        spans = [(m.start(), m.end()) for m in re.finditer(r"=+", border)]
        borders = [i]
        j = i + 1
        raw: list[list[str]] = []
        cont: list[bool] = []
        while j < n:
            t = lines[j][1]
            if re.match(r"^\s*=+( +=+)+\s*$", t):
                borders.append(j)
                j += 1
                if len(borders) == 3 or (j < n and not lines[j][1].strip()) or j >= n:
                    break
                continue
            if not t.strip():
                j += 1
                continue
            if re.match(r"^\s*-+( +-+)+\s*$", t):
                j += 1
                continue
            cells = []
            for k, (a, b) in enumerate(spans):
                end = len(t) if k == len(spans) - 1 else spans[k + 1][0]
                cells.append(t[a:end].strip())
            first_blank = not t[spans[0][0]:spans[0][1]].strip() and _indent(t) >= off
            raw.append(cells)
            cont.append(first_blank)
            j += 1
        rows: list[list[str]] = []
        for cells, c in zip(raw, cont):
            if c and rows:
                rows[-1] = [(a + " " + b).strip() for a, b in zip(rows[-1], cells)]
            else:
                rows.append(cells)
        header_n = 0
        if len(borders) == 3:
            # the rows before the second border are the header
            hdr_lines = [q for q in range(borders[0] + 1, borders[1]) if lines[q][1].strip()]
            header_n = 0
            seen = 0
            for cells, c in zip(raw, cont):
                if seen >= len(hdr_lines):
                    break
                seen += 1
                header_n += 0 if c else 1
        self._table(rows, header_n, cap, lines[i][0], ctx)
        return j

    def _grid(self, tl: list[str], ln: int, ctx: dict, cap: str | None) -> None:
        """A grid table: '+---+' rules, '|' cell walls; a '+===+' rule closes the header."""
        tl = [t.strip() for t in tl]
        if not tl:
            return
        cols = [m.start() for m in re.finditer(r"\+", tl[0])]
        rows: list[list[str]] = []
        header_n = 0
        cur: list[list[str]] | None = None
        for t in tl:
            if t.startswith("+"):
                if cur is not None:
                    rows.append([" ".join(" ".join(x) for x in [c]).strip() for c in cur])
                cur = None
                if "=" in t:
                    header_n = len(rows)
                continue
            if cur is None:
                cur = [[] for _ in range(len(cols) - 1)]
            for k in range(len(cols) - 1):
                a, b = cols[k], cols[k + 1]
                seg = t[a + 1:b] if b <= len(t) else t[a + 1:]
                cur[k].append(seg.strip(" |"))
        self._table(rows, header_n, cap, ln, ctx)

    def _list_table(self, content, ctx, cap, header_n) -> None:
        rows: list[list[str]] = []
        for _, t in content:
            s = t.rstrip()
            m = re.match(r"^\*\s+-\s*(.*)$", s.strip())
            if m and _indent(t) == 0:
                rows.append([m.group(1)])
                continue
            m = re.match(r"^-\s*(.*)$", s.strip())
            if m and rows and _indent(t) <= 4:
                rows[-1].append(m.group(1))
                continue
            if rows and s.strip():
                rows[-1][-1] = (rows[-1][-1] + " " + s.strip()).strip()
        self._table(rows, header_n, cap, content[0][0] if content else 0, ctx)

    def _csv_table(self, content, opts, ctx, cap) -> None:
        text = "\n".join(t for _, t in content)
        rows = [r for r in csv.reader(io.StringIO(text), skipinitialspace=True) if r]
        hdr = [next(csv.reader(io.StringIO(opts["header"]), skipinitialspace=True))] if opts.get("header") else []
        self._table(hdr + rows, len(hdr) or _int(opts.get("header-rows")), cap, content[0][0] if content else 0,
                    ctx)


def parse(text: str, labels: dict[str, str] | None = None) -> tuple[list[Block], dict]:
    """Blocks of one page in printed order, and what was left out ({directive: count})."""
    p = _Parser(labels or {})
    lines = [(k + 1, ln.expandtabs(4).rstrip()) for k, ln in enumerate(text.replace("\r\n", "\n").split("\n"))]
    p.parse(lines, {})
    return p.blocks, p.dropped
