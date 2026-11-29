"""A documentation site's troubleshooting pages (reStructuredText sources) and a parameter definitions file ->
a verified maintenance pack, structure by rules (`maint.kind: docs`).

Per page (`parser: maint-rst`, rst.py), as the published page prints it:
  * sections from the section titles; paragraphs, list items and code blocks as paragraphs under them;
  * an admonition (warning, caution, danger, note, tip, important, attention, hint, seealso) is one guard
    section of that class, guarding the section it is printed in (or the list item it is printed inside);
    `pack_meta.guard_classes` declares the classes used, most severe first, with the tone the contract
    defines for each;
  * a table is a reference table: columns named from the header with roles (reftables.role_of), one
    section per row so every cell is verbatim; a table named in `maint.message_tables` (failure message
    | cause | solution) becomes symptoms, trees and signal patterns instead (tables.py);
  * a decision the page prints ("If the motor does not spin at full speed try lowering SERVO3_MIN") is a
    tree: the condition is the symptom, the instruction its actions;
  * causes the page prints as a list ("Contributing factors to that are: ...") followed by the remedies
    it prints ("Possible Solutions: ...") are a tree of ordered checks: each cause is asked in order,
    Yes leads to the remedies, the last No to the documentation's own way to get help (`maint.escalate`);
  * an enumerated list of two or more items is a procedure, its items the steps in printed order (an
    admonition printed inside an item guards that step);
  * "In firmware versions 4.5 or later", "Rover-4.7 (and higher)", "prior to 4.5" leading a paragraph or
    item (or in a section title) is a condition over the declared `firmware` attribute (type version),
    scoping that paragraph, item or section; one in the middle of a sentence scopes nothing.

Parameters (`parser: maint-params-xml`, params.py): one reference table per group, kind `parameter`.
A tree node, a cause or an action that names a parameter gets a `reference` requirement whose `ident` is
that parameter's row (`<table_id>#<ord>`), and its section cites the row's section (`xref cites`).

Signal patterns are checked against the firmware's own messages (`maint.firmware.messages`, firmware.py):
before and after, how many firmware messages match exactly one pattern (in both forms the vehicle sends:
"PreArm:" and "Arm:"), several, only one form, or none, and which documentation rows match no message the
firmware sends. A pattern the firmware shows to be wrong is replaced by the
firmware's own form; a firmware message the table lacks gets a signal row only when a page prints it.
"""

from __future__ import annotations

import json
import re
import sqlite3
import sys
from dataclasses import dataclass, field
from pathlib import Path

from ..corpus import Corpus, harvest_home
from ..embed import make_embedder
from ..fetch import load_lock, read_raw
from ..model import Node as SecNode, ParsedDoc
from ..pack import write_pack
from ..stage import Stage
from ..textutil import canonical_json, is_verbatim, norm_ws, sha256_json, sha256_text, slug
from . import firmware as fw, params as pdef, rst, tables

VERIFIER = "maint-docs:v1"
# Sphinx admonition classes, most severe first: (id, label as the page prints it, must_show, tone)
GUARD_CLASSES = [("danger", "Danger", True, "danger"), ("warning", "Warning", True, "warning"),
                 ("caution", "Caution", True, "caution"), ("attention", "Attention", True, "notice"),
                 ("important", "Important", True, "notice"), ("error", "Error", True, "warning"),
                 ("note", "Note", False, "note"), ("tip", "Tip", False, "note"), ("hint", "Hint", False, "note"),
                 ("seealso", "See also", False, "note")]
VERBS = ("adjust", "change", "check", "reverse", "set", "try", "use", "connect", "disconnect", "remove", "replace",
         "reboot", "restart", "raise", "lower", "increase", "decrease", "reduce", "move", "ensure", "make", "upgrade",
         "update", "disable", "enable", "repeat", "redo", "re-do", "calibrate", "recalibrate", "unplug", "plug",
         "swap", "see", "refer", "consult", "wait", "add", "install", "reinstall", "select", "clear", "reset",
         "verify", "confirm", "inspect", "mount", "relocate", "tighten", "run", "perform", "contact", "report",
         "follow", "fix", "rotate", "place", "power", "re-run", "rerun", "lengthen", "shorten",
         "configure", "assign", "flip", "invert", "swap")
# verbs that open an instruction when no comma or "then" marks where the condition ends
STRONG = ("try", "change", "reverse", "adjust", "check", "set", "use", "replace", "reboot", "increase", "decrease",
          "lower", "raise", "see", "upgrade", "remove", "connect", "follow", "repeat", "recalibrate", "calibrate")
_NOT_BEFORE_VERB = {"been", "being", "has", "have", "had", "was", "were", "gets", "get", "for", "with", "from", "into",
                    "of", "in", "on", "at", "by", "as", "do", "does", "did", "not", "to", "will", "would", "can", "could", "should", "may", "might",
                    "must", "the", "a", "an", "and", "or", "you", "it", "they", "we", "don't", "doesn't", "won't",
                    "cannot", "can't", "is", "are", "be", "will", "that", "which", "who", "it's"}
_PARAM = re.compile(r"\b[A-Z][A-Z0-9]*_[A-Z0-9_]*[A-Z0-9]\b")
_CAUSES = re.compile(r"(?i)\b(causes?|contributing factors|factors|reasons?|caused by|due to|possible problems)\b[^.]*:$")
_REMEDIES = re.compile(r"(?i)^(possible\s+)?(solutions?|remed(?:y|ies)|fix(?:es)?|what to do)\b")
_VER = r"(?:(?:ArduPilot|Rover)[- ]?|firmware\s+versions?\s+|versions?\s+)?v?([34]\.\d+(?:\.\d+)?)"
_GE = re.compile(_VER + r"\s*\(?\s*(?:and|or)\s+(?:later|newer|higher|above|up)\s*\)?", re.I)
_LT = re.compile(r"(?:firmware\s+versions?\s+)?(?:prior\s+to|before|earlier\s+than|older\s+than)\s+" + _VER, re.I)
_OTHER_SOFTWARE = re.compile(r"(?i)mission planner|qgroundcontrol|mavproxy|blheli|am32|bootloader|esc firmware|"
                             r"u-?blox|gps firmware")


def cfg(corpus: Corpus) -> dict:
    return corpus.raw.get("maint") or {}


@dataclass
class Build:
    stage: Stage
    report: dict = field(default_factory=lambda: {"pages": 0, "sections": 0, "guards": {}, "tables": 0, "table_rows": 0,
                                                  "trees": {"messages": 0, "decisions": 0, "ordered_checks": 0},
                                                  "applic": {"found": 0, "scoped": 0, "statements": []},
                                                  "dropped": {}, "parameters": 0, "parameter_groups": 0,
                                                  "parameter_links": 0, "unfit": []})
    provs: dict = field(default_factory=dict)
    used: set = field(default_factory=set)
    rows: list = field(default_factory=list)          # (table, row dict, prov_id)
    items: list = field(default_factory=list)         # (SecNode, Block, page) for decision and cause detection
    headings: dict = field(default_factory=dict)      # section_id -> SecNode
    guards: list = field(default_factory=list)        # (guard section id, host section id)
    applic: list = field(default_factory=list)
    params: dict = field(default_factory=dict)        # NAME -> (row id, row section id)
    nodes: dict = field(default_factory=dict)         # section_id -> SecNode (every staged page node)
    attrs_used: set = field(default_factory=set)

    def uid(self, s: str) -> str:
        base, k = s, 2
        while s in self.used:
            s = f"{base}~{k}"
            k += 1
        self.used.add(s)
        return s

    def prov(self, table: str, key: str, item, problems: list[str], notes: list[str]) -> str:
        pid = sha256_text(f"docs|{table}|{key}")[:20]
        self.provs[pid] = {"prov_id": pid, "backend": "deterministic", "model": "rules", "prompt_id": "harvest.maint.docs",
                           "prompt_version": "1", "prompt_sha256": sha256_text(VERIFIER), "input_sha256": sha256_json(item),
                           "output_sha256": sha256_text(canonical_json(item)), "created_at": "", "verifier": VERIFIER,
                           "verdict": "fail" if problems else "pass",
                           "notes": json.dumps({"row": f"{table}:{key}", "problems": problems, "notes": notes},
                                               ensure_ascii=False)}
        return pid


# ---- pages -> sections -----------------------------------------------------------------------------
def stage_page(b: Build, rec: dict, text: str, site: str, labels: dict, mt: dict | None, tb_ctx: dict) -> None:
    blocks, dropped = rst.parse(rst.for_site(text, site), labels)
    for k, v in dropped.items():
        b.report["dropped"][k] = b.report["dropped"].get(k, 0) + v
    sid = rec["source_id"]
    roots: list[SecNode] = []
    containers: list[tuple[int, SecNode]] = []
    current: SecNode | None = None
    pcount: dict[str, int] = {}
    adm_open: dict[int, SecNode] = {}
    item_at: dict[int, SecNode] = {}         # the last list item printed at each depth (an admonition inside it guards it)
    title = next((x.text for x in blocks if x.kind == "heading"), sid)
    cite0 = title
    for blk in blocks:
        if blk.kind == "heading":
            while containers and containers[-1][0] >= blk.level:
                containers.pop()
            parent = containers[-1][1] if containers else None
            node = SecNode(b.uid(f"{sid}" if not parent else f"{sid}:{slug(blk.text, 48)}"), "section",
                           blk.text if not parent else f"{cite0}, {blk.text}", heading=blk.text, own_text=blk.text)
            (parent.add(node) if parent else roots.append(node))
            containers.append((blk.level, node))
            current = node
            b.headings[node.section_id] = node
            b.items.append((node, blk, sid))
            continue
        if current is None:
            current = SecNode(b.uid(sid), "section", cite0, heading=cite0, own_text=cite0)
            roots.append(current)
            containers.append((0, current))
        host = current
        if blk.adm:
            if blk.depth > 0 and item_at.get(blk.depth - 1) is not None:
                host = item_at[blk.depth - 1]   # printed inside a list item (a step): it guards that item
            kind = blk.adm if blk.adm in {c[0] for c in GUARD_CLASSES} else "note"
            text_ = blk.text if blk.kind != "table" else " | ".join(" | ".join(r) for r in blk.header + blk.rows)
            g = adm_open.get(blk.adm_id)
            if g is None:
                pcount[host.section_id] = pcount.get(host.section_id, 0) + 1
                label = dict((c[0], c[1]) for c in GUARD_CLASSES).get(kind, kind.title())
                g = SecNode(b.uid(f"{host.section_id}/{kind}-{pcount[host.section_id]}"), kind,
                            f"{host.citation}, {label}", heading=blk.adm_title or label.upper(), own_text=text_)
                host.add(g)
                adm_open[blk.adm_id] = g
                b.guards.append((g.section_id, host.section_id))
                b.report["guards"][kind] = b.report["guards"].get(kind, 0) + 1
            else:
                g.own_text = (g.own_text + "\n" + text_).strip()
            b.items.append((g, blk, sid))
            continue
        if blk.kind == "table":
            mtab = mt if (mt and blk.caption and mt.get("caption", "").lower() in blk.caption.lower()) else None
            if mtab:
                _message_table(b, blk, host, mtab, tb_ctx)
            else:
                _ref_table(b, blk, host, sid)
            continue
        pcount[host.section_id] = pcount.get(host.section_id, 0) + 1
        node = SecNode(b.uid(f"{host.section_id}-p{pcount[host.section_id]}"),
                       "step" if blk.kind == "item" and blk.enum else "paragraph",
                       f"{host.citation} ¶{pcount[host.section_id]}", own_text=blk.text)
        host.add(node)
        b.items.append((node, blk, sid))
        if blk.kind == "item":
            item_at[blk.depth] = node
            for d in [d for d in item_at if d > blk.depth]:
                del item_at[d]
        elif blk.depth == 0:
            item_at.clear()
    doc = ParsedDoc(sid, roots)
    for n, _ in doc.walk():
        b.nodes[n.section_id] = n
    b.report["sections"] += b.stage.add_doc(doc)
    b.report["pages"] += 1


def _message_table(b: Build, blk: rst.Block, host: SecNode, mt: dict, ctx: dict) -> None:
    tb: tables.TableBuild = ctx["tb"]
    cols = mt.get("columns") or {"message": 0, "cause": 1, "solution": 2}
    header = blk.header[0] if blk.header else None
    tnode = SecNode(b.uid(f"{tb.prefix}:{slug(blk.caption or 'messages', 48)}"), "table",
                    f"{host.citation}, {blk.caption}" if blk.caption else host.citation, heading=blk.caption,
                    own_text=norm_ws(f"{blk.caption or ''} {' | '.join(header or [])}"))
    host.add(tnode)
    for cells in blk.rows:
        ctx["rows"].append(tables.message_row(tb, cells, cols, header, tnode, b.uid))
    ctx["cells"] = ctx.get("cells", []) + [list(r) for r in blk.rows]


def _ref_table(b: Build, blk: rst.Block, host: SecNode, sid: str) -> None:
    from .reftables import kind_of, role_of
    header = blk.header[-1] if blk.header else None
    width = max([len(r) for r in blk.rows] + [len(header or [])] + [0])
    if not blk.rows or width < 2:
        return
    labels = [(header[i] if header and i < len(header) and header[i] else f"Column {i + 1}") for i in range(width)]
    ids, seen = [], {}
    for lab in labels:
        base = re.sub(r"[^a-z0-9]+", "_", lab.lower()).strip("_")[:24] or "col"
        seen[base] = seen.get(base, 0) + 1
        ids.append(base if seen[base] == 1 else f"{base}_{seen[base]}")
    roles = [role_of(lab, []) for lab in labels]
    if "key" not in roles and not any(r in ("code", "pattern", "item") for r in roles):
        k = next((i for i, r in enumerate(roles) if r == "text"), 0)
        roles[k] = "key"
    cols = [{"id": i, "label": lab, "role": r} for i, lab, r in zip(ids, labels, roles)]
    title = blk.caption or f"{host.heading or host.citation}: {' / '.join(labels)}"
    tid = slug(f"{sid}-{blk.caption or host.heading or 'table'}", 56)
    tid = b.uid(f"t:{tid}")[2:]
    tnode = SecNode(b.uid(f"{host.section_id}/table-{slug(blk.caption or 'table', 32)}"), "table",
                    f"{host.citation}, {blk.caption or 'table'}", heading=blk.caption or None,
                    own_text=" | ".join(labels))
    host.add(tnode)
    tp = b.prov("ref_table", tid, {"columns": cols, "title": title}, [], ["a printed table"])
    b.rows.append(("ref_table", {"table_id": tid, "title": title, "kind": kind_of(cols), "section_id": tnode.section_id,
                                 "columns": json.dumps(cols, ensure_ascii=False), "lang": "en"}, tp))
    for k, cells in enumerate(blk.rows, 1):
        cellmap = {ids[i]: c for i, c in enumerate(cells) if i < len(ids) and c}
        if not cellmap:
            continue
        rnode = SecNode(b.uid(f"{tnode.section_id}/r{k}"), "paragraph", f"{tnode.citation}, row {k}",
                        own_text="\n".join(cellmap.values()))
        tnode.add(rnode)
        rp = b.prov("ref_row", f"{tid}#{k}", cellmap, [], [])
        b.rows.append(("ref_row", {"table_id": tid, "ord": k, "cells": json.dumps(cellmap, ensure_ascii=False),
                                   "section_id": rnode.section_id, "lang": "en"}, rp))
        b.report["table_rows"] += 1
    b.report["tables"] += 1


# ---- procedures ------------------------------------------------------------------------------------
def procedures(b: Build) -> None:
    """An enumerated list of two or more items is a procedure: its steps in printed order, titled by the section
    title it is printed under (the list's own lead-in paragraph when that ends with a colon)."""
    runs: dict[tuple, list] = {}
    order = []
    prev = None
    for node, blk, sid in b.items:
        if blk.kind == "item" and blk.enum and not blk.adm:
            key = (sid, blk.list_id)            # list numbers restart on every page
            if key not in runs:
                runs[key] = []
                order.append((key, prev, sid))
            runs[key].append(node)
        if blk.kind in ("para", "heading") and not blk.adm and blk.depth == 0:
            prev = (node, blk)
    used = set()
    for lid, lead, sid in order:
        steps = runs[lid]
        if len(steps) < 2:
            continue
        head = _heading_of(b, steps[0])
        title = head.heading if head is not None and head.heading else sid
        if lead and lead[1].kind == "para" and lead[0].own_text.rstrip().endswith(":") and len(lead[0].own_text) < 160:
            title = lead[0].own_text.rstrip().rstrip(":").strip()
        pid = f"p{sha256_text(f'{sid}|{lid}|{title}')[:6]}-{slug(title, 40)}"
        while pid in used:
            pid += "x"
        used.add(pid)
        problems = [f"step {k} is not verbatim" for k, n in enumerate(steps, 1)
                    if not is_verbatim(n.own_text, b.stage.text(n.section_id) or "")]
        pp = b.prov("procedure", pid, {"title": title, "steps": [n.own_text for n in steps]}, problems,
                    ["an enumerated list: its items are the steps, in printed order"])
        b.rows.append(("procedure", {"proc_id": pid, "title": title, "kind": "task", "summary": title,
                                     "roles": "[]", "lang": "en"}, pp))
        for k, n in enumerate(steps, 1):
            sp = b.prov("proc_step", f"{pid}#{k}", {"text": n.own_text}, problems, [])
            b.rows.append(("proc_step", {"proc_id": pid, "ord": k, "text": n.own_text, "detail": "{}",
                                         "check_kind": "note", "section_ids": json.dumps([n.section_id]),
                                         "deficiency": None, "lang": "en"}, sp))
        b.report["procedures"] = b.report.get("procedures", 0) + 1
        b.report["procedure_steps"] = b.report.get("procedure_steps", 0) + len(steps)


# ---- parameters ------------------------------------------------------------------------------------
def stage_params(b: Build, rec: dict, data: bytes) -> None:
    groups, head = pdef.parse(data)
    sid = rec["source_id"]
    ver = head.get("tag") or ""
    root = SecNode(b.uid(sid), "section", f"Parameters ({ver})" if ver else "Parameters",
                   heading=f"Parameters ({ver})" if ver else "Parameters", own_text=f"Parameters ({ver})")
    cols = pdef.COLUMNS
    for g in groups:
        gtitle = f"{g.name.rstrip('_')} parameters" if g.kind == "library" else f"{g.name} parameters"
        gnode = SecNode(b.uid(f"{sid}:{slug(g.name, 40) or 'group'}"), "table", f"{root.citation}, {gtitle}",
                        heading=gtitle, own_text=f"{gtitle}\n" + " | ".join(c["label"] for c in cols))
        root.add(gnode)
        tid = b.uid(f"t:params-{slug(g.name, 40) or 'group'}")[2:]
        tp = b.prov("ref_table", tid, {"columns": cols, "title": gtitle}, [], [f"parameter group {g.name}"])
        b.rows.append(("ref_table", {"table_id": tid, "title": gtitle, "kind": "parameter",
                                     "section_id": gnode.section_id, "columns": json.dumps(cols), "lang": "en"}, tp))
        for k, p in enumerate(g.params, 1):
            cells, lines = pdef.row(p)
            rnode = SecNode(b.uid(f"{gnode.section_id}/{slug(p.name, 48)}"), "paragraph", f"{gnode.citation}: {p.name}",
                            heading=p.name, own_text="\n".join(lines))
            gnode.add(rnode)
            rid = f"{tid}#{k}"
            rp = b.prov("ref_row", rid, cells, [], [])
            b.rows.append(("ref_row", {"table_id": tid, "ord": k, "cells": json.dumps(cells, ensure_ascii=False),
                                       "section_id": rnode.section_id, "lang": "en"}, rp))
            b.params.setdefault(p.name, (rid, rnode.section_id))
            b.report["parameters"] += 1
            if p.vehicles:
                b.report.setdefault("parameter_vehicles", 0)
                b.report["parameter_vehicles"] += 1
        b.report["parameter_groups"] += 1
    b.report["parameter_file"] = head
    b.report["sections"] += b.stage.add_doc(ParsedDoc(sid, [root]))


# ---- decisions and ordered checks --------------------------------------------------------------------
def split_decision(s: str) -> tuple[str, str] | None:
    """'If X, do Y' / 'If X then do Y' / 'If X do Y' -> (X as printed, 'do Y' as printed); None when the part
    after the condition is not an instruction, or the condition is not one a reader can check on its own
    (a pronoun pointing back, an open parenthesis or quote)."""
    m = re.match(r"^If\s+(.+)$", s.strip())
    if not m:
        return None
    out = _split(m.group(1))
    if not out:
        return None
    cond, act = out
    if re.match(r"(?i)(it|this|that|so|not|yes|no|these|those)\b", cond) or len(cond.split()) < 3:
        return None
    if cond.count("(") != cond.count(")") or cond.count("“") != cond.count("”") or cond.count('"') % 2:
        return None
    m2 = re.match(r"^(.*?)\s+please$", cond, re.I)
    if m2:                          # "If another port is used please set ...": "please" opens the instruction
        cond, act = m2.group(1), cond[len(m2.group(1)):].strip() + " " + act
    if act.rstrip().endswith(":") or len(re.sub(r"(?i)^please\s+", "", act).split()) < 2:
        return None                 # the instruction is the list that follows: not printed in this sentence
    return cond, act


def _split(rest: str) -> tuple[str, str] | None:
    verbs = "|".join(re.escape(v) for v in VERBS)
    mm = re.match(r"^(.+?)(?:,\s*(?:then\s+)?|\s+then\s+)((?:please\s+)?(?:" + verbs + r")\b.*)$", rest, re.I)
    if mm and len(mm.group(1).split()) >= 2 and not re.match(r"(?i)\S+\s+(?:by|to|at|on|up)\b", mm.group(2)):
        return mm.group(1).strip(), mm.group(2).strip()
    if re.search(r"\bthen\b", rest, re.I) or "," in rest.split(".")[0]:
        return None                 # a "then" or a comma that does not lead to an instruction: not a decision
    strong = "|".join(re.escape(v) for v in STRONG)
    for v in re.finditer(r"\b(" + strong + r")\b", rest, re.I):
        after = rest[v.end():]
        if re.match(r"\s+(?:not|by|to|at|on|as|up)\b", after) or not v.group(1)[0].islower():
            continue                # "move not", "set by", "set to 3", "update at": not an instruction
        before = rest[:v.start()].split()
        if len(before) < 3 or before[-1].lower().strip(",") in _NOT_BEFORE_VERB or before[-1].lower().endswith("ly"):
            continue
        return rest[:v.start()].strip().rstrip(","), rest[v.start():].strip()
    return None


def decisions(b: Build, texts: dict) -> None:
    """Trees from printed decisions in list items and paragraphs: condition -> its actions."""
    tids = {r[0] for r in b.stage.conn.execute("SELECT tree_id FROM fault_tree")}
    for node, blk, sid in b.items:
        if blk.kind not in ("item", "para") or blk.adm:
            continue
        sents = tables.sentences(node.own_text)
        for i, s in enumerate(sents):
            d = split_decision(s)
            if not d:
                continue
            cond, act = d
            acts = tables.sentences(act)
            for nxt in sents[i + 1:]:
                if nxt.startswith("If ") or len(acts) >= 4:
                    break
                acts.append(nxt)
            title = cond[0].upper() + cond[1:]
            tid = "ti" + sha256_text(f"{node.section_id}|{s}")[:6]       # short: node ids stay apart in item ids
            while tid in tids:
                tid += "x"
            tids.add(tid)
            nodes = [(f"{tid}.sy", "symptom", cond, node.section_id, {"kind": "ack"})]
            edges = [(f"{tid}.sy", 1, "Continue", f"{tid}.a1", 0)]
            for j, a in enumerate(acts, 1):
                last = j == len(acts)
                nodes.append((f"{tid}.a{j}", "action", a, node.section_id, None if last else {"kind": "ack"}))
                if not last:
                    edges.append((f"{tid}.a{j}", 1, "Done", f"{tid}.a{j + 1}", 0))
            if _write_tree(b, tid, title, nodes, edges, [], [node.section_id], texts, [f"printed decision: {s[:80]!r}"]):
                b.report["trees"]["decisions"] += 1
                _symptom(b, tid, title, nodes[0][0], node.section_id)
                _applic_from_section(b, tid, node.section_id)


def ordered_checks(b: Build, texts: dict, escalate: tuple[str, str] | None) -> None:
    """A printed list of causes and the remedies printed after it: ask each cause in order."""
    seq = b.items
    for i, (node, blk, sid) in enumerate(seq):
        if blk.kind not in ("para", "item") or blk.adm or not _CAUSES.search(blk.text.strip()):
            continue
        causes = []
        j = i + 1
        lid = None
        while j < len(seq) and seq[j][1].kind == "item" and (lid is None or seq[j][1].list_id == lid):
            lid = seq[j][1].list_id
            causes.append(seq[j][0])
            j += 1
        if len(causes) < 2:
            continue
        host = _heading_of(b, node)
        # the remedies: a later "Solutions" heading or paragraph in the same section, and the list under it
        rem = []
        k = j
        while k < len(seq) and k < j + 12:
            n2, b2, _ = seq[k]
            if b2.kind == "heading" and b2.level <= (next((x[1].level for x in seq[:i][::-1] if x[1].kind == "heading"),
                                                          0)) and not _REMEDIES.match(b2.text):
                break
            if b2.kind in ("heading", "para") and _REMEDIES.match(b2.text.strip()):
                q = k + 1
                lid2 = None
                while q < len(seq) and seq[q][1].kind == "item" and (lid2 is None or seq[q][1].list_id == lid2):
                    lid2 = seq[q][1].list_id
                    rem.append(seq[q][0])
                    q += 1
                break
            k += 1
        if not rem or host is None or escalate is None:
            b.report["unfit"].append({"section": host.section_id if host else node.section_id,
                                      "why": "printed causes with no printed remedy list" if not rem else "no escalation"})
            continue
        title = host.heading or host.citation
        tid = "tc" + sha256_text(node.section_id)[:6]          # the cause list's own lead-in: one tree per list
        while b.stage.conn.execute("SELECT 1 FROM fault_tree WHERE tree_id=?", (tid,)).fetchone():
            tid += "x"
        nodes = [(f"{tid}.sy", "symptom", host.own_text, host.section_id, {"kind": "ack"})]
        edges = []
        facets = [(f"{tid}.sy", "possible", n + 1, c.own_text, c.section_id) for n, c in enumerate(causes)]
        first_rem = f"{tid}.r1"
        for n, c in enumerate(causes, 1):
            nodes.append((f"{tid}.c{n}", "check", c.own_text, c.section_id, {"kind": "yes_no"}))
            edges.append((f"{tid}.sy" if n == 1 else f"{tid}.c{n - 1}", 1 if n == 1 else 2, "Continue" if n == 1 else "No",
                          f"{tid}.c{n}", 0))
            edges.append((f"{tid}.c{n}", 1, "Yes", first_rem, 0))
        nodes.append((f"{tid}.esc", "escalate", escalate[1], escalate[0], None))
        edges.append((f"{tid}.c{len(causes)}", 2, "No", f"{tid}.esc", 0))
        for n, r in enumerate(rem, 1):
            last = n == len(rem)
            nodes.append((f"{tid}.r{n}", "action", r.own_text, r.section_id, None if last else {"kind": "ack"}))
            if not last:
                edges.append((f"{tid}.r{n}", 1, "Done", f"{tid}.r{n + 1}", 0))
        if _write_tree(b, tid, title, nodes, edges, facets, [host.section_id], texts,
                       [f"printed causes ({len(causes)}) and remedies ({len(rem)})"]):
            b.report["trees"]["ordered_checks"] += 1
            _symptom(b, tid, title, nodes[0][0], host.section_id)


def _heading_of(b: Build, node: SecNode) -> SecNode | None:
    """The section title a block is printed under (its nearest enclosing heading)."""
    n = node if node.section_id in b.headings else b.nodes.get(node.parent_id or "")
    while n is not None and n.section_id not in b.headings:
        n = b.nodes.get(n.parent_id or "")
    return n


def _walk(n: SecNode):
    yield n
    for c in n.children:
        yield from _walk(c)


def _write_tree(b: Build, tid: str, title: str, nodes, edges, facets, sec_ids, texts: dict, notes) -> bool:
    st = b.stage
    problems = []
    for n in nodes:
        t = texts.get(n[3]) if n[3] in texts else st.text(n[3])
        if not is_verbatim(n[2], t or ""):
            problems.append(f"node {n[0]} text is not verbatim in {n[3]}")
    for f in facets:
        if not is_verbatim(f[3], st.text(f[4]) or ""):
            problems.append(f"facet of {f[0]} is not verbatim in {f[4]}")
    pid = b.prov("fault_tree", tid, {"title": title, "nodes": [n[2] for n in nodes]}, problems, notes)
    st.conn.execute("INSERT INTO fault_tree (tree_id, title, system, entry_node, section_ids, lang, prov_id) "
                    "VALUES (?,?,?,?,?,?,?)", (tid, title, None, nodes[0][0], json.dumps(sec_ids), "en", pid))
    for nid, kind, text, sec, expect in nodes:
        npid = b.prov("fault_node", nid, {"text": text, "kind": kind}, problems, [])
        st.conn.execute("INSERT INTO fault_node (node_id, tree_id, kind, text, section_id, expect, target, proc_id, lang, "
                        "prov_id) VALUES (?,?,?,?,?,?,?,?,?,?)",
                        (nid, tid, kind, text, sec, canonical_json(expect) if expect else None, None, None, "en", npid))
    for frm, ordn, label, to, retry in edges:
        st.conn.execute("INSERT INTO fault_edge (from_node, ord, label, cond, to_node, retry) VALUES (?,?,?,?,?,?)",
                        (frm, ordn, label, None, to, retry))
    for node, facet, ordn, text, sec in facets:
        st.conn.execute("INSERT INTO fault_facet (node_id, facet, ord, text, section_id) VALUES (?,?,?,?,?)",
                        (node, facet, ordn, text, sec))
    if problems:
        b.report["unfit"].append({"tree": tid, "why": problems[:2]})
    return not problems


def _symptom(b: Build, tid: str, title: str, entry: str, sec: str) -> None:
    spid = b.prov("symptom", f"s-{tid[2:]}", {"title": title}, [], ["title: the printed condition or section title"])
    b.stage.conn.execute("INSERT INTO symptom (symptom_id, tree_id, title, system, synonyms, lang, prov_id) "
                         "VALUES (?,?,?,?,?,?,?)", (f"s-{tid[2:]}", tid, title, None, "[]", "en", spid))


# ---- applicability by firmware version ------------------------------------------------------------------
def version_statement(text: str) -> tuple[dict, str] | None:
    """A firmware-version statement leading a block ("In firmware versions 4.5 or later, ...", "Rover-4.7 (and
    higher) supports ...", "For firmware versions prior to 4.5, ...") -> (condition, statement as printed)."""
    t = text.strip()
    if _OTHER_SOFTWARE.search(t.split(".")[0]):
        return None
    if _GE.search(t) and _LT.search(t):
        return None                 # the block describes both sides of a version boundary: it scopes nothing
    lead = re.match(r"^(?:(?:In|For|From|With|Since|Starting with|Starting in)\s+)?", t, re.I).end()
    for rx, op in ((_GE, "ge"), (_LT, "lt")):
        m = rx.match(t, lead) or (rx.match(t, 1) if t.startswith("(") else None)
        if m:
            return {"attr": "firmware", "op": op, "value": m.group(1)}, t[m.start():m.end()].strip().rstrip(",")
    return None


def scope_versions(b: Build) -> None:
    for node, blk, sid in b.items:
        if blk.kind not in ("heading", "para", "item"):
            continue
        txt = node.own_text if blk.kind != "heading" else blk.text
        hits = len(_GE.findall(txt)) + len(_LT.findall(txt))
        if not hits:
            continue
        b.report["applic"]["found"] += hits
        vs = version_statement(txt)
        if not vs:
            b.report["applic"]["statements"].append({"section": node.section_id, "scoped": False,
                                                     "text": txt[:120]})
            continue
        cond, statement = vs
        b.applic.append({"ref_kind": "section", "ref_id": node.section_id, "cond": cond, "statement": statement,
                         "source": node.section_id})
        b.attrs_used.add("firmware")
        b.report["applic"]["scoped"] += 1
        b.report["applic"]["statements"].append({"section": node.section_id, "scoped": True, "statement": statement,
                                                 "cond": cond})


def _applic_from_section(b: Build, tid: str, sec: str) -> None:
    for a in list(b.applic):
        if a["ref_kind"] == "section" and a["ref_id"] == sec:
            b.applic.append({**a, "ref_kind": "fault_tree", "ref_id": tid})


def write_applic(b: Build) -> None:
    counts: dict = {}
    for a in b.applic:
        k = (a["ref_kind"], a["ref_id"])
        counts[k] = counts.get(k, 0) + 1
        row = {"ref_kind": a["ref_kind"], "ref_id": a["ref_id"], "ord": counts[k],
               "cond": json.dumps(a["cond"], ensure_ascii=False), "statement": a["statement"],
               "source_section_id": a["source"]}
        problems = [] if is_verbatim(a["statement"], b.stage.text(a["source"]) or "") else ["statement not verbatim"]
        pid = b.prov("applic", f"{a['ref_kind']}:{a['ref_id']}#{counts[k]}", row, problems,
                     [f"printed applicability {a['statement']!r}"])
        b.rows.append(("applic", row, pid))


# ---- parameter links ----------------------------------------------------------------------------------
def link_params(b: Build) -> None:
    """A node (or the section of a cause) that names a parameter: a `reference` requirement to the parameter's
    row (ident = the row id), and the node's section cites the row's section."""
    st = b.stage
    seen = set()
    for nid, tid, text, sec in st.conn.execute("SELECT node_id, tree_id, text, section_id FROM fault_node").fetchall():
        names = [m.group(0) for m in _PARAM.finditer(text)]
        facets = [r[0] for r in st.conn.execute("SELECT text FROM fault_facet WHERE node_id=?", (nid,))]
        for f in facets:
            names += [m.group(0) for m in _PARAM.finditer(f)]
        ordn = 0
        for name in dict.fromkeys(names):
            if name not in b.params or (nid, name) in seen:
                continue
            seen.add((nid, name))
            rid, rsec = b.params[name]
            ordn += 1
            psec = sec if name in (st.text(sec) or "") else next(
                (r[0] for r in st.conn.execute("SELECT section_id FROM fault_facet WHERE node_id=?", (nid,))
                 if name in (st.text(r[0]) or "")), sec)
            row = {"ref_kind": "fault_node", "ref_id": nid, "ord": ordn, "kind": "reference", "text": name,
                   "ident": rid, "qty": None, "section_id": psec}
            pid = b.prov("requirement", f"fault_node:{nid}#{ordn}", row, [], [f"names parameter {name}"])
            b.rows.append(("requirement", row, pid))
            st.conn.execute("INSERT OR IGNORE INTO xref (from_id, to_id, kind) VALUES (?,?,'cites')", (psec, rsec))
            b.report["parameter_links"] += 1


# ---- signal patterns against the firmware ----------------------------------------------------------------
def doc_examples(tb: tables.TableBuild) -> dict[str, list[str]]:
    out = {}
    for (title,) in tb.stage.conn.execute("SELECT DISTINCT title FROM signal_map WHERE signal_kind=?", (tb.signal_kind,)):
        out[title] = tables.examples_for(title, tb.signal_prefix, tb.instance_nouns)
    return out


def _skeleton(s: str) -> set[str]:
    """A message's words without values, tags or placeholders, as stems (EKF3x -> ekf3, degs ~ deg)."""
    s = re.sub(r"%[-+ #0-9.]*[a-zA-Z]", "", s)
    s = re.sub(r"^(?:PreArm|Arm)\s*:\s*", "", s.strip())
    s = re.sub(r"^AHRS:\s*", "", s)
    s = re.sub(r"(?<=[0-9A-Z_])[xyz](?=\b|_)", "", s)
    stop = {"x", "y", "z", "by", "the", "a", "an", "of", "to", "is", "are", "be", "for", "in", "on", "at"}
    out = set()
    for w in re.findall(r"[a-z][a-z0-9_]+", s.lower().replace("’", "'")):
        if w in stop:
            continue
        if "_" in w:                # a parameter name is one word, whole
            out.add(w)
            continue
        out.add((w[:-1] if len(w) > 3 and w.endswith("s") else w)[:5])
    return out


def _overlap(a: set, b: set) -> int:
    """Words of `a` found in `b`, a near spelling counting ("SERVx_FUNCTION" ~ "SERVO_FUNCTION")."""
    from difflib import SequenceMatcher
    n = 0
    for w in a:
        if w in b or any(len(w) > 5 and SequenceMatcher(None, w, v).ratio() >= 0.85 for v in b):
            n += 1
    return n


def _tags(messages: list[dict]) -> list[str]:
    """Subsystem tags the firmware puts in front of a library's message ("AHRS: ", "DroneCAN: ")."""
    out = {}
    for m in messages:
        t = re.match(r"^([A-Za-z][\w]*): (?=\S)", m["format"])
        if t:
            out[t.group(1)] = out.get(t.group(1), 0) + 1
    return [t for t, n in sorted(out.items(), key=lambda x: -x[1]) if n >= 2]


def firmware_fix(b: Build, tb: tables.TableBuild, messages: list[dict], status: list[str], texts_by_page: dict) -> dict:
    """Score, fix patterns the firmware shows to be wrong, add rows for undocumented messages a page prints."""
    st = b.stage
    prefixes = tb.signal_prefix if isinstance(tb.signal_prefix, (list, tuple)) else [tb.signal_prefix]

    def patterns():
        return [{"pattern": r[0], "title": r[1]} for r in
                st.conn.execute("SELECT pattern, title FROM signal_map WHERE signal_kind=?", (tb.signal_kind,))]
    exs = doc_examples(tb)
    before_pats = [{"pattern": tables.pattern_for(t, prefixes[0], tb.instance_nouns), "title": t} for t in exs]
    before_exs = {t: tables.examples_for(t, prefixes[0], tb.instance_nouns)[:2] for t in exs}
    before = fw.verify(messages, before_pats, before_exs)
    mid = fw.verify(messages, patterns(), exs)
    # a stale row the firmware sends behind a subsystem tag ("AHRS: EK3 sources require GPS"): the tag becomes an
    # optional part of the documentation's own pattern
    fixes = []
    clear = [m for m in messages if not fw.opaque(m["format"])]
    regs = [(m["format"], re.compile(fw.regular_form(m["format"]), re.I)) for m in clear]
    for title in list(mid["stale"]):
        found = []
        row0 = st.conn.execute("SELECT pattern FROM signal_map WHERE signal_kind=? AND title=?",
                               (tb.signal_kind, title)).fetchone()
        pre = tables.prefix_regex(prefixes)
        for tag in _tags(clear):
            hits = []
            for ex in exs[title]:          # the documentation's example, behind the tag, is a firmware message
                body = re.sub(r"^\s*(?:PreArm|Arm)\s*:\s*", "", ex)
                hits = [f for f, rx in regs if rx.match(f"PreArm: {tag}: {body}")]
                if hits:
                    break
            if not hits and row0 and pre and pre in row0[0]:
                # or a firmware message behind the tag matches the documentation's pattern (a name for its x)
                trx = re.compile(row0[0][3:].replace(pre, pre + f"(?:{tables._esc(tag)}\\s*:\\s*)?", 1), re.I)
                hits = [m["format"] for m in clear if m["format"].startswith(tag + ": ") and trx.match(fw.sample(m["format"]))]
            if hits:
                found.append((tag, hits))
        tags_hit = sorted({t for t, _ in found})
        if len(tags_hit) == 1:
            row = st.conn.execute("SELECT pattern FROM signal_map WHERE signal_kind=? AND title=?",
                                  (tb.signal_kind, title)).fetchone()
            pre = tables.prefix_regex(prefixes)
            if row and pre and pre in row[0]:
                tagged = row[0].replace(pre, pre + f"(?:{tables._esc(tags_hit[0])}\\s*:\\s*)?", 1)
                st.conn.execute("UPDATE signal_map SET pattern=? WHERE signal_kind=? AND title=?",
                                (tagged, tb.signal_kind, title))
                fixes.append({"message": title, "firmware": found[0][1][:3], "fix": f"optional tag {tags_hit[0]!r}",
                              "pattern": tagged})
                exs[title] = exs[title] + [f"PreArm: {tags_hit[0]}: " + re.sub(r"^\s*(?:PreArm|Arm)\s*:\s*", "", exs[title][0])]
    mid = fw.verify(messages, patterns(), exs)
    # a stale row whose message the firmware sends in another form: the firmware's form becomes its pattern
    claimed = {f for fs in mid["produced_by"].values() for f in fs}
    for title in mid["stale"]:
        sk = _skeleton(title)
        if len(sk) < 1:
            continue
        cands = []
        for m in clear:
            if m["format"] in claimed:
                continue
            fk = _skeleton(m["format"])
            if not fk:
                continue
            common = _overlap(sk, fk)
            cover = common / len(sk)                 # the documentation's words the firmware's message has
            j = common / (len(sk) + len(fk) - common)
            if cover >= 0.75 and j >= 0.4:
                cands.append((round(cover + j, 6), m["format"]))
        cands.sort(reverse=True)
        if cands and (len(cands) == 1 or cands[1][0] < cands[0][0]):
            fmt = cands[0][1]
            # the firmware's form beside the documentation's own (an older firmware may still send that one)
            pat = (f"re:^\\s*{tables.prefix_regex(prefixes)}(?:{tables.message_regex(title, tb.instance_nouns)}|"
                   f"{fw.format_body(fmt)})\\s*\\.?\\s*$")
            old = st.conn.execute("SELECT pattern, prov_id FROM signal_map WHERE signal_kind=? AND title=?",
                                  (tb.signal_kind, title)).fetchone()
            if old is None:
                continue
            st.conn.execute("UPDATE signal_map SET pattern=? WHERE signal_kind=? AND title=?", (pat, tb.signal_kind, title))
            fixes.append({"message": title, "firmware": fmt, "fix": "the firmware's form", "score": cands[0][0],
                          "pattern": pat})
            claimed.add(fmt)
    after_exs = dict(exs)
    for f in fixes:     # the fixed rows are checked by what the firmware sends, not by the documentation's form
        if f.get("fix") == "the firmware's form":
            after_exs[f["message"]] = after_exs[f["message"]] + [fw.sample(f["firmware"])]
    after = fw.verify(messages, patterns(), after_exs)
    # a stale row the firmware sends as a plain status text (not as a pre-arm failure)
    sts = [re.compile(r"^\s*" + fw.regular_form(x)[len(r"^\s*(?:PreArm|Arm):\s*"):], re.I) for x in status
           if len(re.sub(r"%[-+ #0-9.]*[a-zA-Z]|[^A-Za-z]", "", x)) >= 10]
    stale_status = [t for t in after["stale"]
                    if any(rx.match(re.sub(r"^\s*(?:PreArm|Arm)\s*:\s*", "", e)) for rx in sts for e in exs.get(t, []))]
    # firmware messages no pattern matches: a signal row when a page prints the message, else listed
    added, undocumented = [], []
    for rec in after["unmatched"]:
        fmt = rec["format"]
        lit = re.sub(r"%[-+ #0-9.]*[a-zA-Z]", "\u0000", fmt).split("\u0000")
        core = max(lit, key=len).strip(" :")
        hit = quote = None
        if len(core.split()) >= 3:
            for sec, text in texts_by_page.items():
                k = text.lower().find(core.lower())
                if k >= 0:
                    hit, quote = sec, text[k:k + len(core)]       # as the page prints it
                    break
        if hit:
            pat = tables.pattern_from_format(fmt, prefixes)
            gp = b.prov("signal_map", f"{tb.signal_kind}:{pat}", {"pattern": pat, "message": fmt}, [],
                        [f"firmware message printed on the page: {core!r}"])
            st.conn.execute("INSERT INTO signal_map (signal_kind, pattern, title, tree_id, node_id, section_id, quote, "
                            "prov_id) VALUES (?,?,?,?,?,?,?,?)", (tb.signal_kind, pat, fmt, None, None, hit, quote, gp))
            added.append({"format": fmt, "section": hit})
        else:
            undocumented.append(fmt)
    final = fw.verify(messages, patterns(), after_exs)

    def brief(r):
        return {k: r[k] for k in ("messages", "opaque", "exactly_one", "several", "partial", "none", "exactly_one_rate",
                                  "several_rate", "partial_rate", "none_rate", "doc_rows", "doc_rows_stale")}
    return {"before": brief(before), "after": brief(final), "pattern_fixes": fixes, "rows_added": added,
            "undocumented": undocumented, "stale_rows": final["stale"],
            "stale_but_sent_as_status_text": stale_status,
            "ambiguous": [{"format": a["format"], "patterns": a["patterns"]} for a in final["ambiguous"]],
            "prefix_fix": "patterns accept 'PreArm:' and 'Arm:' (the firmware sends pre-arm failures as 'Arm:' during "
                          "an arming attempt); typeset quotes match plain ones; standalone x/y/z are values"}


# ---- the build ----------------------------------------------------------------------------------------------
def doc_sources(corpus: Corpus) -> list[tuple[dict, bytes, dict]]:
    lock = load_lock(corpus)["sources"]
    raw = {s["id"]: s for s in corpus.raw.get("sources") or []}
    out = []
    for spec in corpus.sources:
        if spec.parser not in ("maint-rst", "maint-params-xml"):
            continue
        if spec.optional and spec.id not in lock:
            continue
        rec, data = read_raw(corpus, spec.id)
        out.append((rec, data, {"parser": spec.parser, "topic": raw.get(spec.id, {}).get("topic"),
                                **spec.parser_options}))
    return out


def message_rows(corpus: Corpus) -> dict[str, list[list[str]]]:
    """{source id: rows of its message table} (for the synonyms task)."""
    m = cfg(corpus)
    labels = _labels(corpus)
    out = {}
    for mt in m.get("message_tables") or []:
        spec = next((s for s in corpus.sources if s.id == mt["source"]), None)
        if spec is None:
            continue
        _, data = read_raw(corpus, spec.id)
        blocks, _ = rst.parse(rst.for_site(data.decode("utf-8"), m.get("site", "")), labels)
        for blk in blocks:
            if blk.kind == "table" and blk.caption and mt.get("caption", "").lower() in blk.caption.lower():
                out[mt.get("id_prefix", spec.id)] = blk.rows
    return out


def synonyms(corpus: Corpus, offline: bool, log=sys.stderr) -> tuple[dict, dict]:
    from .build import ledger
    m = cfg(corpus)
    by, reps = {}, {}
    cdir = (corpus.dir / m.get("cache_dir", "cache") / "synonyms").resolve()
    for mt in m.get("message_tables") or []:
        rows = message_rows(corpus).get(mt.get("id_prefix", mt["source"])) or []
        cols = mt.get("columns") or {"message": 0, "cause": 1, "solution": 2}
        by[mt["source"]], reps[mt["source"]] = tables.run_synonyms(rows, cols, (m.get("synonyms") or {}).get("author"),
                                                                   cdir, offline, ledger(corpus), log)
    return by, reps


def _labels(corpus: Corpus) -> dict:
    p = cfg(corpus).get("labels")
    return json.loads((corpus.dir / p).read_text())["labels"] if p else {}


def stage_docs(corpus: Corpus, stage_path: Path, log=sys.stderr) -> tuple[Stage, Build, dict, dict, dict | None, dict]:
    """Every source staged with its structure, no model call: (stage, build, the message table's report,
    pack_meta, the firmware verification, the synonyms report)."""
    from .blocks import engine_supports
    from .build import DEFAULT_LEVELS
    m = cfg(corpus)
    site = m.get("site", "")
    labels = _labels(corpus)
    syn, syn_rep = synonyms(corpus, offline=True, log=log)
    stage = Stage(stage_path)
    b = Build(stage)
    mts = {mt["source"]: mt for mt in m.get("message_tables") or []}
    tb_ctx: dict = {}
    srcs = doc_sources(corpus)
    for rec, data, opts in srcs:
        stage.add_source(rec)
        if opts["parser"] == "maint-params-xml":
            stage_params(b, rec, data)
            continue
        mt = mts.get(rec["source_id"])
        if mt:
            tb_ctx = {"tb": tables.TableBuild(stage, rec["source_id"], mt.get("id_prefix", rec["source_id"]),
                                              mt.get("citation_prefix", ""), mt.get("signal_kind", "message"),
                                              mt.get("signal_prefix", ""), mt.get("instance_nouns")), "rows": []}
            stage_page(b, rec, data.decode("utf-8"), site, labels, mt, tb_ctx)
            tables.finish(tb_ctx["tb"], tables.group_rows(tb_ctx["rows"]), syn.get(rec["source_id"]))
        else:
            stage_page(b, rec, data.decode("utf-8"), site, labels, None, {})
    texts = {}
    b.report["trees"]["messages"] = tb_ctx["tb"].report["trees"] if tb_ctx else 0
    scope_versions(b)
    decisions(b, texts)
    esc = None
    if m.get("escalate"):
        e = m["escalate"]
        esc_sec = next((n.section_id for n, blk, sid in b.items if sid == e["source"] and e["text"] in n.own_text), None)
        esc = (esc_sec, e["text"]) if esc_sec else None
    ordered_checks(b, texts, esc)
    procedures(b)
    link_params(b)
    # signals against the firmware
    fwrep = None
    if tb_ctx and (m.get("firmware") or {}).get("messages"):
        fwd = json.loads((corpus.dir / m["firmware"]["messages"]).read_text())
        page_texts = {n.section_id: n.own_text for n, blk, sid in b.items if n.own_text and sid not in mts}
        fwrep = firmware_fix(b, tb_ctx["tb"], fwd["messages"], fwd.get("status_texts") or [], page_texts)
        fwrep["source"] = {"repository": fwd.get("source"), "tag": fwd.get("tag"), "commit": fwd.get("commit"),
                           "helpers": fwd.get("helpers"), "messages_file": m["firmware"]["messages"]}
    for g, host in b.guards:
        stage.conn.execute("INSERT OR IGNORE INTO xref VALUES (?,?,'guards')", (g, host))
        pid = b.prov("xref", f"guard:{g}->{host}", {"guard": g, "host": host}, [],
                     ["an admonition guards the section it is printed in"])
        stage.conn.execute("INSERT OR IGNORE INTO _row_prov VALUES ('xref', ?, ?)",
                           (json.dumps([g, host, "guards"], separators=(",", ":")), pid))
    write_applic(b)
    for table, row, pid in b.rows:
        stage.insert(table, {**row, "prov_id": pid})
    for pr in b.provs.values():
        stage.add_provenance(pr)
    stage.add_equipment(corpus.equipment)
    stage.commit()
    # pack_meta
    meta = {"facets": json.dumps([{"id": "possible", "label": m.get("cause_label", "Cause")}]),
            "levels": json.dumps(m.get("levels") or DEFAULT_LEVELS), "open_facet": "possible"}
    if m.get("signal_kinds"):
        meta["signal_kinds"] = json.dumps(m["signal_kinds"])
    if fwrep:
        meta["signal_pattern_basis"] = json.dumps({
            "derived_from": "documentation (the pre-arm table's message column), checked against the firmware's "
                            "arming failure messages; patterns the firmware shows to be wrong use the firmware's form",
            "verified_against_firmware": True,
            "firmware": {k: fwrep["source"][k] for k in ("repository", "tag", "commit")},
            "messages": fwrep["after"]["messages"], "exactly_one_rate": fwrep["after"]["exactly_one_rate"],
            "several_rate": fwrep["after"]["several_rate"], "none_rate": fwrep["after"]["none_rate"],
            "doc_rows_stale": fwrep["after"]["doc_rows_stale"]})
    used_kinds = {r[0] for r in stage.conn.execute(
        "SELECT DISTINCT s.kind FROM section s JOIN xref x ON x.from_id = s.section_id WHERE x.kind='guards'")}
    if engine_supports("guard_classes"):
        classes = [{"id": c[0], "label": c[1], "rank": k, "must_show": c[2], "tone": c[3]}
                   for k, c in enumerate([c for c in GUARD_CLASSES if c[0] in used_kinds], 1)]
        if not engine_supports("guard.tone"):
            classes = [{k: v for k, v in c.items() if k != "tone"} for c in classes]
        meta["guard_classes"] = json.dumps(classes)
    # the attributes the pack declares: those its statements use, and those the corpus declares so a connected
    # vehicle's identity (firmware, hash, vehicle type, board) is written to the unit (`maint.attributes`)
    from .applic import attribute_decls
    decls = attribute_decls(b.attrs_used)
    for a in m.get("attributes") or []:
        if a["id"] not in {d["id"] for d in decls}:
            decls.append({k: a[k] for k in ("id", "label", "type", "source") if k in a})
    if decls:
        meta["attributes"] = json.dumps(decls)
    meta["min_reader"] = "2"
    for k in ("attribution", "license", "license_url"):
        if m.get(k):
            meta[k] = str(m[k])
    return stage, b, (tb_ctx["tb"].report if tb_ctx else {}), meta, fwrep, syn_rep


def build_docs(corpus: Corpus, out_dir: Path | None, harvest: str, pubkey: str | None = None,
               embedder_cfg: dict | None = None, log=sys.stderr) -> dict:
    from .build import _learn_into, verify_graph, work
    m = cfg(corpus)
    out_dir = out_dir or harvest_home() / "packs" / corpus.pack_id / "docs"
    stage, b, tbrep, meta, fwrep, syn_rep = stage_docs(corpus, work(corpus) / "stage-docs.sqlite", log)
    emb = make_embedder(embedder_cfg if embedder_cfg is not None else corpus.raw.get("embedder") or {"kind": "hash"})
    try:
        res = write_pack(stage, out_dir, corpus.pack_id, corpus.version, corpus.corpus_id, emb, release=True,
                         bake_backends={"author": "rules", "synonyms": (m.get("synonyms") or {}).get("author")},
                         lang=corpus.lang, extra_meta=meta)
    finally:
        if emb is not None:
            emb.close()
    rep = verify_graph(harvest, out_dir, pubkey)
    learn = _learn_into(corpus, stage, out_dir, "rules", meta, [], embedder_cfg, harvest, pubkey, log) \
        if (rep.get("ok") and (m.get("learn") or m.get("presentations"))) else None
    pc = sqlite3.connect(next(out_dir.glob("*.sqlite")))
    counts = {t: pc.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0] for t in
              ("section", "fault_tree", "fault_node", "symptom", "signal_map", "ref_table", "ref_row", "applic",
               "requirement", "procedure", "proc_step", "question")
              if pc.execute("SELECT 1 FROM sqlite_master WHERE name=?", (t,)).fetchone()}
    guards = dict(pc.execute("SELECT s.kind, COUNT(*) FROM section s JOIN xref x ON x.from_id=s.section_id "
                             "WHERE x.kind='guards' GROUP BY s.kind").fetchall())
    if fwrep:
        tbrep["pattern_basis"] = {"derived_from": "documentation, checked against the firmware",
                                  "verified_against_firmware": True,
                                  "firmware_verification": {k: fwrep[k] for k in ("before", "after")}}
    summary = {"pack": res, "pages": b.report["pages"], "sections_staged": b.report["sections"], "counts": counts,
               "guards": guards, "trees": b.report["trees"], "reference_tables": b.report["tables"],
               "reference_rows": b.report["table_rows"], "parameters": b.report["parameters"],
               "parameter_groups": b.report["parameter_groups"], "parameter_file": b.report.get("parameter_file"),
               "parameter_vehicles": b.report.get("parameter_vehicles", 0),
               "parameter_links": b.report["parameter_links"], "applicability": b.report["applic"],
               "dropped": b.report["dropped"], "unfit": b.report["unfit"], "message_table": {
                   k: tbrep.get(k) for k in ("rows", "trees", "symptoms", "signals", "unfit", "pattern_collisions",
                                             "pattern_misses", "pattern_basis")},
               "firmware_verification": fwrep, "synonyms": syn_rep, "learn": learn, "graph": rep.get("graph"),
               "ok": rep.get("ok"),
               "verdicts": dict(stage.conn.execute("SELECT verdict, COUNT(*) FROM provenance GROUP BY verdict").fetchall())}
    (work(corpus) / "build-docs.json").write_text(json.dumps(summary, indent=2, default=str, ensure_ascii=False))
    return summary
