"""Text from a scanned page ships as a transcription: flagged, its page image beside it, and held for review
when the recognised words and the reading disagree on what a technician acts on."""

from __future__ import annotations

import json

from harvest_pipeline.maint.assemble import Assembly, Ctx
from harvest_pipeline.maint.layout import PageModel, Region, Word
from harvest_pipeline.maint.spans import critical_differences
from harvest_pipeline.stage import Stage


def test_critical_differences():
    assert critical_differences("Torque the nut to 25 lb-in.", "Torque the nut to 25 lb-in.") == []
    assert critical_differences("Torque the nut to 25 lb-in.", "Torque the nut to 26 lb-in.") == ["number"]
    assert critical_differences("Set meter to 12 V.", "Set meter to 12 A.") == ["unit"]
    assert critical_differences("Install filter 12-3456-1.", "Install filter 12-3466-1.") == ["number", "part number"]
    assert critical_differences("Do not start the engine.", "Do start the engine.") == ["negation"]
    assert critical_differences("Remove the cover", "Rernove the cover") == []          # a letter slip is not judged


def _scan_page() -> PageModel:
    pm = PageModel("s", 0, 612, 792, label="1", ocr=True)
    for rid, text, top in (("p0.r1", "1-1. SERVICE THE PUMP", 50), ("p0.r2", "1. Torque the nut to 25 lb-in.", 70),
                           ("p0.r3", "2. Remove the cover plate.", 90)):
        ids = []
        for x, w in enumerate(text.split()):
            i = len(pm.words)
            pm.words.append(Word(i, w, 50 + 30 * x, top, 78 + 30 * x, top + 10))
            ids.append(i)
        pm.regions.append(Region(rid, "text", (50, top, 560, top + 10), ids, lines=[ids]))
    return pm


def test_a_scanned_page_ships_a_flagged_transcription(tmp_path):
    stage = Stage(tmp_path / "stage.sqlite")
    stage.add_source({"source_id": "s", "title": "t", "publisher": "p", "url": "x", "edition": "1",
                      "retrieved_at": "2026-01-01", "sha256": "0", "media_type": "application/pdf", "license": "test"})
    asm = Assembly(stage, "s", [_scan_page()], "s", "", {
        "reader": "scripted:x", "qualified_readers": [{"reader": "scripted:x", "set": "t", "date": "2026-11-28"}]})
    ctx = Ctx(stage, {}, "s", "s", "scripted:x", {"backend": "scripted", "model_id": "x", "input_sha256": "i",
                                                   "prompt_version": "1", "created_at": ""}, "s@1-1", "p")
    sp = lambda r, t: {"region": r, "text": t}  # noqa: E731
    asm.add_unit(ctx, [0], {"headings": [], "trees": [], "symptoms": [], "codes": [], "equipment": [], "procedures": [
        {"key": "a", "ref": None, "kind": "maintenance", "title": sp("p0.r1", "1-1. SERVICE THE PUMP"), "applies": [],
         "setup": [], "guards": [],
         "steps": [{"text": sp("p0.r2", "1. Torque the nut to 26 lb-in."), "check_kind": "pass_fail", "guards": []},
                   {"text": sp("p0.r3", "2. Rernove the cover plate."), "check_kind": "pass_fail", "guards": []}]}]})
    asm.finish_trees()
    asm.standalone_procedures()
    rec = asm.procs[0]
    v = [asm.provs[p]["verdict"] for p in rec["steps"]]
    # the reading says 26 where the page was recognised as 25: held; a letter slip alone ships, flagged
    assert v == ["needs_review", "pass"]
    notes = json.loads(asm.provs[rec["steps"][1]]["notes"])["notes"]
    assert any("transcribed from a scanned page" in n and "scripted:x" in n for n in notes)
    t = asm.transcribed[f"proc_step:{rec['proc_id']}#2/text"]
    assert t["reader"] == "scripted:x" and t["page_index"] == 1 and 0.85 <= t["similarity"] < 1
    # every section of the page is flagged as the recogniser's transcription, with its page image
    asm.write({0: "page-s-1"})
    assert asm.transcribed_sections and all(x["reader"] == "ocr" and x["asset_id"] == "page-s-1"
                                            for x in asm.transcribed_sections.values())
