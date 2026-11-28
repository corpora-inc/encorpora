"""Release writer: stage -> `<pack_id>-<version>.sqlite` + `manifest.json` (signed when a key is set).

Release rule: generated rows ship only with a `pass` provenance verdict; the provenance rows of
shipped items ship with them. Chunks (retrieval units), FTS5 indexes and int8 embeddings are
built here, from shipped rows only.
"""

from __future__ import annotations

import datetime as dt
import json
import os
import sqlite3
from pathlib import Path

from . import SCHEMA_VERSION, schema
from .embed import Embedder, quantize
from .sign import load_private_key, sign_manifest
from .stage import Stage
from .tasks.units import own_lines
from .textutil import sha256_bytes

PLAIN = ("source", "section", "xref", "equipment", "topic", "skill")


def _copy(src: sqlite3.Connection, dst: sqlite3.Connection, table: str, where: str | None = None,
          order: str | None = None) -> int:
    cols = schema.table_columns(src, table)
    q = f"SELECT {','.join(cols)} FROM {table}" + (f" WHERE {where}" if where else "")
    q += f" ORDER BY {order or ','.join(cols[:3])}"
    rows = src.execute(q).fetchall()
    dst.executemany(f"INSERT INTO {table} ({','.join(cols)}) VALUES ({','.join('?' * len(cols))})",
                    [tuple(r) for r in rows])
    return len(rows)


def _chunks(stage: Stage, dst: sqlite3.Connection) -> list[tuple[str, str, str, str, str | None]]:
    """(chunk_id, ref_kind, ref_id, text, title) for every retrieval unit, deterministic order."""
    out = []
    heads: dict[str, str | None] = {}
    rows = stage.conn.execute("SELECT * FROM section ORDER BY ord").fetchall()
    by_id = {r["section_id"]: r for r in rows}
    for r in rows:
        if r["kind"] in ("part", "subpart", "figure"):
            continue
        own = "\n".join(own_lines(stage, r["section_id"]))
        if not own:
            continue
        path, p = [], r
        while p is not None:
            if p["heading"] and p["kind"] not in ("part",):
                path.append(p["heading"])
            p = by_id.get(p["parent_id"]) if p["parent_id"] else None
        path.reverse()
        lead = ""
        parent = by_id.get(r["parent_id"]) if r["parent_id"] else None
        if parent is not None and parent["kind"] == "paragraph":
            lead = "\n".join(own_lines(stage, parent["section_id"]))[:300]
        title = f"{r['citation']} " + " > ".join(path) if path else r["citation"]
        text = "\n".join(x for x in (title, lead, own) if x)
        heads[r["section_id"]] = title
        out.append((f"s:{r['section_id']}", "section", r["section_id"], text, title))
    sec_title = lambda sid: (by_id[sid]["citation"] if sid in by_id else sid)  # noqa: E731
    for r in dst.execute("SELECT term_id, term, definition, section_id, quote FROM term ORDER BY term_id"):
        out.append((f"t:{r[0]}", "term", r[0], f"{r[1]}: {r[2]}\n{r[4] or ''}".strip(), sec_title(r[3])))
    for r in dst.execute("SELECT fact_id, statement, quote, section_id FROM fact ORDER BY fact_id"):
        out.append((f"f:{r[0]}", "fact", r[0], f"{r[1]}\n{r[2]}", sec_title(r[3])))
    for r in dst.execute("SELECT section_id, level, body FROM explanation ORDER BY section_id, level"):
        out.append((f"e:{r[0]}:{r[1]}", "explanation", f"{r[0]}:{r[1]}", r[2], sec_title(r[0])))
    for r in dst.execute("SELECT answer_id, question FROM answer ORDER BY answer_id"):
        out.append((f"a:{r[0]}", "answer", r[0], r[1], None))
    if schema.has_table(dst, "ref_row"):
        # a reference table's row is found by its key or code and its meaning
        tabs = {r[0]: (r[1], json.loads(r[2])) for r in dst.execute("SELECT table_id, title, columns FROM ref_table")}
        for tid, ordn, cells in dst.execute("SELECT table_id, ord, cells FROM ref_row ORDER BY table_id, ord"):
            title, cols = tabs.get(tid, (tid, []))
            c = json.loads(cells)
            take = [x["id"] for x in cols if x["role"] in ("key", "code", "pattern", "item")] + \
                [x["id"] for x in cols if x["role"] in ("meaning", "cause", "text")]

            def flat(v):
                return "; ".join(v) if isinstance(v, list) else (v.get("text", "") if isinstance(v, dict) else str(v))
            text = " ".join(flat(c[k]) for k in take if k in c) or " ".join(flat(v) for v in c.values())
            out.append((f"r:{tid}#{ordn}", "ref_row", f"{tid}#{ordn}", f"{title}\n{text}", title))
    if schema.has_table(dst, "symptom"):
        shows = {}
        if schema.has_table(stage.conn, "_presentation"):
            shows = {r[0]: json.loads(r[1]) for r in stage.conn.execute("SELECT symptom_id, shows FROM _presentation")}
        for r in dst.execute("SELECT symptom_id, title, synonyms, tree_id FROM symptom ORDER BY symptom_id"):
            try:
                syn = [x for x in json.loads(r[2] or "[]") if isinstance(x, str)]
            except ValueError:
                syn = []
            # what a technician might say: the title and synonyms, the printed cause, first question and
            # possible problems (the tree's opening), and how the problem shows up (baked, own key)
            printed = _tree_opening(dst, r[3])
            text = ". ".join(x.rstrip(".") for x in [r[1], *syn, *printed, *shows.get(r[0], [])] if x)
            out.append((f"y:{r[0]}", "symptom", r[0], text, r[1]))
    for r in dst.execute("SELECT s.proc_id, s.ord, s.text, s.detail, p.title FROM proc_step s "
                         "JOIN procedure p USING (proc_id) ORDER BY s.proc_id, s.ord"):
        try:
            detail = json.loads(r[3] or "{}")
        except ValueError:
            detail = {}
        op = detail.get("operator") if isinstance(detail, dict) else None
        out.append((f"p:{r[0]}#{r[1]}", "proc_step", f"{r[0]}#{r[1]}", "\n".join(x for x in (r[2], op) if x), r[4]))
    return out


def _tree_opening(dst: sqlite3.Connection, tree_id: str) -> list[str]:
    """A tree's opening as printed: the entry, the first node after it, and their possible-problem and
    reason facets (a message table's printed cause lives there)."""
    if not schema.has_table(dst, "fault_tree"):
        return []
    t = dst.execute("SELECT entry_node FROM fault_tree WHERE tree_id=?", (tree_id,)).fetchone()
    out, node = [], t[0] if t else None
    for _ in range(2):
        if node is None:
            break
        n = dst.execute("SELECT text, kind FROM fault_node WHERE node_id=?", (node,)).fetchone()
        if n is None:
            break
        if n[1] != "symptom":
            out.append(n[0])
        out += [f[0] for f in dst.execute("SELECT text FROM fault_facet WHERE node_id=? AND facet IN "
                                          "('possible','reason') ORDER BY facet, ord", (node,))]
        e = dst.execute("SELECT to_node FROM fault_edge WHERE from_node=? ORDER BY ord LIMIT 1", (node,)).fetchone()
        node = e[0] if e else None
    return out


def _node_texts(dst: sqlite3.Connection) -> list[tuple[str, str, str]]:
    """(node_id, title, text) of every shipped course-tree node. Nodes are embedded apart from the rule
    chunks (`course_node_vec`), so a conversational turn can search the tree first and an answer's
    retrieval never sees them; the engine scores them lexically in memory."""
    rows = dst.execute("SELECT node_id, title, summary, hard, mistakes, exam FROM course_node ORDER BY node_id")
    return [(r[0], r[1], "\n".join(x for x in r[1:] if x)) for r in rows]


def has_maint_rows(src: sqlite3.Connection) -> bool:
    """A stage carries maintenance content when any maintenance table has a row."""
    return any(schema.has_table(src, t) and src.execute(f"SELECT 1 FROM {t} LIMIT 1").fetchone()
               for t in schema.maint_tables())


# Release filters for the maintenance tables (CONTRACT "Maintenance tables"). Generated rows need a
# passing provenance; rows without a provenance column ship with their parent. A tree ships whole.
_PASS = "prov_id IN (SELECT prov_id FROM temp._pass)"   # the stage's passing ids, copied in first
MAINT_ORDER = ("section_loc", "asset", "section_asset", "fault_tree", "fault_node", "fault_edge", "fault_facet",
               "requirement", "symptom", "ref_table", "ref_row", "signal_map", "applic", "equip_attr", "equip_ident",
               "history", "failure_mode")


def _maint_filter(table: str, release: bool) -> str | None:
    if table in ("section_loc", "section_asset"):
        return "section_id IN (SELECT section_id FROM section)"
    if not release:
        return None
    if table == "history":
        return "event_id IN (SELECT event_id FROM temp._hist_pass)"
    return {
        "fault_tree": _PASS,
        "fault_node": f"{_PASS} AND tree_id IN (SELECT tree_id FROM fault_tree)",
        "fault_edge": "from_node IN (SELECT node_id FROM fault_node) AND to_node IN (SELECT node_id FROM fault_node)",
        "fault_facet": "node_id IN (SELECT node_id FROM fault_node)",
        "requirement": f"{_PASS} AND ((ref_kind='procedure' AND ref_id IN (SELECT proc_id FROM procedure))"
                       " OR (ref_kind='fault_tree' AND ref_id IN (SELECT tree_id FROM fault_tree))"
                       " OR (ref_kind='fault_node' AND ref_id IN (SELECT node_id FROM fault_node)))",
        "symptom": f"{_PASS} AND tree_id IN (SELECT tree_id FROM fault_tree)",
        "signal_map": f"{_PASS} AND ((tree_id IN (SELECT tree_id FROM fault_tree)"
                      " AND (node_id IS NULL OR node_id IN (SELECT node_id FROM fault_node)))"
                      " OR (tree_id IS NULL AND node_id IS NULL AND section_id IN (SELECT section_id FROM section)))"
                      " AND (row_id IS NULL OR row_id IN (SELECT table_id || '#' || ord FROM ref_row))",
        "ref_table": f"{_PASS} AND section_id IN (SELECT section_id FROM section)",
        "ref_row": f"{_PASS} AND table_id IN (SELECT table_id FROM ref_table)"
                   " AND section_id IN (SELECT section_id FROM section)",
        "applic": f"{_PASS} AND source_section_id IN (SELECT section_id FROM section) AND ("
                  "(ref_kind='section' AND ref_id IN (SELECT section_id FROM section))"
                  " OR (ref_kind='procedure' AND ref_id IN (SELECT proc_id FROM procedure))"
                  " OR (ref_kind='proc_step' AND ref_id IN (SELECT proc_id || '#' || ord FROM proc_step))"
                  " OR (ref_kind='fault_tree' AND ref_id IN (SELECT tree_id FROM fault_tree))"
                  " OR (ref_kind='fault_node' AND ref_id IN (SELECT node_id FROM fault_node))"
                  " OR (ref_kind='ref_row' AND ref_id IN (SELECT table_id || '#' || ord FROM ref_row))"
                  " OR (ref_kind='ref_cell' AND substr(ref_id, 1, instr(ref_id, '/') - 1) IN "
                  "(SELECT table_id || '#' || ord FROM ref_row)))",
    }.get(table)


def _copy_filtered(src: sqlite3.Connection, dst: sqlite3.Connection, table: str, where: str | None) -> int:
    """Copy rows of `table` whose `where` holds in the destination (it may name tables copied before)."""
    cols = schema.table_columns(src, table)
    rows = src.execute(f"SELECT {','.join(cols)} FROM {table} ORDER BY {','.join(cols[:3])}").fetchall()
    dst.execute(f"CREATE TEMP TABLE _in AS SELECT * FROM main.{table} WHERE 0")
    dst.executemany(f"INSERT INTO _in ({','.join(cols)}) VALUES ({','.join('?' * len(cols))})", [tuple(r) for r in rows])
    n = dst.execute(f"INSERT INTO main.{table} ({','.join(cols)}) SELECT {','.join(cols)} FROM _in"
                    + (f" WHERE {where}" if where else "")).rowcount
    dst.execute("DROP TABLE _in")
    return n


def write_pack(stage: Stage, out_dir: Path, pack_id: str, version: str, corpus_id: str,
               embedder: Embedder | None, release: bool = True, bake_backends: dict | None = None,
               built_at: str | None = None, lang: str = "en", extra_meta: dict[str, str] | None = None,
               files: list[tuple[str, Path]] | None = None) -> dict:
    """`extra_meta`: more pack_meta keys (app data, CONTRACT "Content read API"); they may not
    replace a key the pack itself sets. `files`: (path in the pack, file on disk) to ship beside
    the database and list in the signed manifest (page images, figures)."""
    out_dir.mkdir(parents=True, exist_ok=True)
    name = f"{pack_id}-{version}.sqlite"
    path = out_dir / name
    if path.exists():
        path.unlink()
    src = stage.conn
    maint = has_maint_rows(src)
    dst = sqlite3.connect(str(path))
    schema.create(dst, maint=maint)
    counts: dict[str, int] = {}
    for t in PLAIN:
        if t == "xref" and maint and release:
            # a guard (warning, caution, note -> what it guards) is a finding: it ships when it passed
            counts[t] = _copy(src, dst, t, where="kind <> 'guards' OR EXISTS (SELECT 1 FROM _row_prov rp "
                              "JOIN provenance p ON p.prov_id = rp.prov_id WHERE rp.tbl='xref' AND p.verdict='pass' "
                              "AND rp.row_key = json_array(xref.from_id, xref.to_id, xref.kind))")
            continue
        counts[t] = _copy(src, dst, t, order="ord" if t == "section" else None)

    ok = "prov_id IN (SELECT prov_id FROM provenance WHERE verdict='pass')" if release else None
    for t in schema.GENERATED:
        counts[t] = _copy(src, dst, t, where=ok)
    counts["answer_alias"] = _copy(src, dst, "answer_alias",
                                   where="answer_id IN (SELECT answer_id FROM answer"
                                         + (f" WHERE {ok})" if ok else ")"))
    # applies_to has no prov_id column; its provenance is in the stage side table
    if release:
        where = ("EXISTS (SELECT 1 FROM _row_prov rp JOIN provenance p ON p.prov_id = rp.prov_id "
                 "WHERE rp.tbl='applies_to' AND p.verdict='pass' AND "
                 "rp.row_key = json_array(applies_to.ref_kind, applies_to.ref_id, applies_to.equip_id))")
    else:
        where = None
    counts["applies_to"] = _copy(src, dst, "applies_to", where=where)
    if maint:
        dst.execute("CREATE TEMP TABLE _pass (prov_id TEXT PRIMARY KEY)")
        dst.executemany("INSERT INTO temp._pass VALUES (?)",
                        src.execute("SELECT prov_id FROM provenance WHERE verdict='pass'").fetchall())
        # history rows carry their provenance in the stage side table (the pack's history has no prov_id)
        dst.execute("CREATE TEMP TABLE _hist_pass (event_id TEXT PRIMARY KEY)")
        if schema.has_table(src, "_row_prov"):
            dst.executemany("INSERT OR IGNORE INTO temp._hist_pass VALUES (?)", src.execute(
                "SELECT json_extract(rp.row_key, '$[0]') FROM _row_prov rp JOIN provenance p ON p.prov_id = rp.prov_id "
                "WHERE rp.tbl = 'history' AND p.verdict = 'pass'").fetchall())
        for t in MAINT_ORDER:
            if not schema.has_table(src, t) or not schema.has_table(dst, t):
                continue        # a table this core's schema does not have yet
            where = _maint_filter(t, release)
            if t == "signal_map" and where and "row_id" not in schema.table_columns(dst, "signal_map"):
                where = where.replace(" AND (row_id IS NULL OR row_id IN (SELECT table_id || '#' || ord FROM ref_row))", "")
            counts[t] = _copy_filtered(src, dst, t, where)
        # a level-2 table the pack does not use is left out: its presence alone asks for a newer reader
        for t in ("applic", "ref_row", "ref_table"):
            if schema.has_table(dst, t) and not dst.execute(f"SELECT 1 FROM {t} LIMIT 1").fetchone() \
                    and (t != "ref_table" or not schema.has_table(dst, "ref_row")):
                dst.execute(f"DROP TABLE {t}")
                counts.pop(t, None)
    # provenance of what ships
    used = set()
    for t in schema.GENERATED + (("fault_tree", "fault_node", "requirement", "symptom", "signal_map", "ref_table",
                                  "ref_row", "applic") if maint else ()):
        if schema.has_table(dst, t):
            used.update(r[0] for r in dst.execute(f"SELECT prov_id FROM {t}"))
    if release:
        used.update(r[0] for r in src.execute(
            "SELECT rp.prov_id FROM _row_prov rp JOIN provenance p ON p.prov_id=rp.prov_id "
            "WHERE rp.tbl IN ('applies_to', 'xref', 'history') AND p.verdict='pass'"))
        prov_rows = [tuple(r) for r in src.execute("SELECT * FROM provenance ORDER BY prov_id") if r[0] in used]
    else:
        prov_rows = [tuple(r) for r in src.execute("SELECT * FROM provenance ORDER BY prov_id")]
    dst.executemany(f"INSERT INTO provenance VALUES ({','.join('?' * 12)})", prov_rows)
    counts["provenance"] = len(prov_rows)

    chunks = _chunks(stage, dst)
    dst.executemany("INSERT INTO chunk (chunk_id, ref_kind, ref_id, text, lang) VALUES (?,?,?,?,?)",
                    [(c[0], c[1], c[2], c[3], lang) for c in chunks])
    dst.execute("INSERT INTO chunk_fts(chunk_fts) VALUES('rebuild')")
    dst.execute("INSERT INTO alias_fts(alias_fts) VALUES('rebuild')")
    counts["chunk"] = len(chunks)

    nodes = _node_texts(dst)

    meta_embed = {}
    if embedder is not None:
        from .embed import core_accepts
        test_ok = os.environ.get("HARVEST_TEST_EMBEDDER") == "1" and embedder.id.startswith("hash-v1-")
        if not core_accepts(embedder.id) and not test_ok:
            raise SystemExit(f"embedder {embedder.id!r}: harvest-core would ignore these vectors (it accepts "
                             "<model>@<gguf sha16>[/mrlN]); bake with a model the device runs, or with no vectors")
    if embedder is not None and chunks:
        vecs = embedder.embed_docs([(c[4], c[3]) for c in chunks])
        dst.executemany("INSERT INTO chunk_vec (chunk_id, vec, scale) VALUES (?,?,?)",
                        [(c[0], *quantize(v)) for c, v in zip(chunks, vecs)])
        counts["chunk_vec"] = len(chunks)
        meta_embed = embedder.meta()
    if embedder is not None and nodes:
        vecs = embedder.embed_docs([(n[1], n[2]) for n in nodes])
        dst.executemany("INSERT INTO course_node_vec (node_id, vec, scale) VALUES (?,?,?)",
                        [(n[0], *quantize(v)) for n, v in zip(nodes, vecs)])
        counts["course_node_vec"] = len(nodes)

    built = built_at or os.environ.get("HARVEST_BUILT_AT") or \
        dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
    meta = {
        "pack_id": pack_id, "version": version, "schema_version": str(SCHEMA_VERSION), "built_at": built,
        "corpus_id": corpus_id, "embedder_id": meta_embed.get("embedder_id", "none"),
        "embed_dim": meta_embed.get("embed_dim", "0"), "bake_backends": json.dumps(bake_backends or {}, sort_keys=True),
        "source_count": str(counts["source"]), "row_counts": json.dumps(counts, sort_keys=True),
        "release": "1" if release else "0",
        **{k: v for k, v in meta_embed.items() if k not in ("embedder_id", "embed_dim")},
    }
    if schema.has_table(src, "_presentation"):
        pres = {r[0]: json.loads(r[1]) for r in src.execute("SELECT symptom_id, shows FROM _presentation ORDER BY 1")
                if dst.execute("SELECT 1 FROM symptom WHERE symptom_id=?", (r[0],)).fetchone()}
        if pres:
            meta["symptom_presentations"] = json.dumps(pres, ensure_ascii=False, sort_keys=True)
    clash = sorted(set(extra_meta or {}) & set(meta))
    if clash:
        raise SystemExit(f"pack_meta keys {clash} are set by the pack itself")
    meta.update(extra_meta or {})
    dst.executemany("INSERT INTO pack_meta (key, value) VALUES (?,?)", sorted(meta.items()))
    dst.commit()
    dst.execute("VACUUM")
    dst.close()

    data = path.read_bytes()
    entries = [{"path": name, "sha256": sha256_bytes(data), "bytes": len(data)}]
    for rel, src_file in files or []:
        target = out_dir / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        blob = Path(src_file).read_bytes()
        target.write_bytes(blob)
        entries.append({"path": rel, "sha256": sha256_bytes(blob), "bytes": len(blob)})
    manifest = {"pack_id": pack_id, "version": version, "schema_version": SCHEMA_VERSION, "files": entries}
    key = load_private_key()
    if key is not None:
        manifest = sign_manifest(manifest, key)
    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n")
    return {"path": str(path), "manifest": str(out_dir / "manifest.json"), "counts": counts,
            "signed": key is not None}
