"""A public maintenance history: a fleet selected from a multi-fleet export read through the induced-schema
path, units from registration and serial checked against each other, duplicates, repeats, failure modes,
data quality and the pack. Every value here is synthetic, in the export's shape."""

from __future__ import annotations

import csv
import datetime as dt
import hashlib
import json
import os
import random
import sqlite3
from pathlib import Path

import pytest
import yaml

COLS = ["OperatorControlNumber", "DifficultyDate", "SubmissionDate", "ReceivingDistrictOffice", "JASCCode",
        "RegistryNNumber", "AircraftMake", "AircraftModel", "AircraftSerialNumber", "AircraftTotalTime",
        "AircraftTotalCycles", "PartName", "PartNumber", "PartCondition", "PartLocation", "Discrepancy"]


def _row(rnd, n, date, reg, make, model, serial, hours, jasc, part, cond, text, pn="UNKNOWN"):
    return {"OperatorControlNumber": f"SYN{date:%Y%m%d}{n:05d}", "DifficultyDate": f"{date:%m/%d/%Y}",
            "SubmissionDate": (date + dt.timedelta(days=rnd.randint(1, 20))).strftime("%Y-%m-%dT%H:%M:%S.250-05:00"),
            "ReceivingDistrictOffice": f"{rnd.choice([3, 7, 21, 29]):02d}", "JASCCode": jasc, "RegistryNNumber": reg,
            "AircraftMake": make, "AircraftModel": model, "AircraftSerialNumber": serial,
            "AircraftTotalTime": str(hours), "AircraftTotalCycles": str(hours // 2), "PartName": part,
            "PartNumber": pn, "PartCondition": cond, "PartLocation": rnd.choice(["ZONE 100", "CABIN", "UNKNOWN"]),
            "Discrepancy": text}


def _export(tmp: Path) -> tuple[Path, list[dict]]:
    """Two yearly files: 30 aircraft of another make (serial prefix RJ), and the fleet's (ACME Z100, Z200)."""
    rnd = random.Random(3)
    tmp.mkdir(parents=True, exist_ok=True)
    years = {2024: [], 2025: []}
    n = 0
    for u in range(30):                                   # another make: the bulk of the file
        h = rnd.randint(2000, 40000)
        for k in range(4):
            n += 1
            h += rnd.randint(30, 300)
            y = 2024 + k % 2
            d = dt.date(y, 1 + (u % 12), 1 + k * 5)
            years[y].append(_row(rnd, n, d, f"{500 + u}QB", "OTHERCO", "O1", f"RJ{100 + u}", h,
                                 rnd.choice(["2120", "3230", "5610"]), "VALVE", "FAILED",
                                 f"valve failed in cruise, replaced it, ops check good {u}-{k}",
                                 pn=f"{rnd.randint(100000, 999999)}" if u % 2 else "UNKNOWN"))

    def fleet(d, reg, model, serial, hours, jasc, text, part="ACTUATOR", cond="CRACKED", make="ACME", pn="UNKNOWN"):
        nonlocal n
        n += 1
        years[d.year].append(_row(rnd, n, d, reg, make, model, serial, hours, jasc, part, cond, text, pn))

    # unit A (901QA, ZA101): a repeat 10 days and 30 h apart; one report whose registration field holds an
    # operator code (its unit found by serial); a part number printed with dashes in the narrative
    fleet(dt.date(2024, 3, 1), "901QA", "Z100", "ZA101", 5000, "3230", "gear actuator cracked, replaced")
    fleet(dt.date(2024, 3, 11), "901QA", "Z100", "ZA101", 5030, "3230", "gear actuator cracked again, replaced")
    fleet(dt.date(2024, 9, 1), "OPXA", "Z100", "ZA101", 5400, "2120", "duct leaking, clamp replaced", part="DUCT",
          cond="LEAKING", pn="10112012215")
    fleet(dt.date(2025, 2, 1), "901QA", "Z100BACME", "ZA101", 5800, "5610",
          "windshield cracked, replaced p/n 101-120122-15", part="WINDSHIELD", pn="10112012215")
    # unit B (902QA, ZB201), and a report of it filed under another make's model: rescued
    fleet(dt.date(2024, 4, 2), "902QA", "Z200", "ZB201", 9000, "5610", "windshield delaminated, replaced",
          part="WINDSHIELD", cond="DELAMINATED")
    fleet(dt.date(2024, 6, 2), "902QA", "Z200", "ZB201", 9100, "2120", "bleed duct cracked, repaired")
    fleet(dt.date(2025, 5, 2), "902QA", "Z200", "ZB201", 9600, "3230", "actuator rod end cracked, replaced")
    fleet(dt.date(2025, 7, 2), "902QA", "O1", "ZB201", 9700, "7200", "engine chip light, removed chip detector",
          part="DETECTOR", cond="CONTAMINATED", make="OTHERCO")
    # unit C, re-registered: 903QA then 904QA, one serial ZA103; two findings the same day (LH and RH), not
    # duplicates; and a report written twice, a duplicate
    fleet(dt.date(2024, 5, 5), "903QA", "Z100", "ZA103", 3000, "5410", "LH MLG support bracket cracked, replaced")
    fleet(dt.date(2024, 5, 5), "903QA", "Z100", "ZA103", 3000, "5410", "RH MLG support bracket cracked, replaced")
    fleet(dt.date(2025, 8, 8), "904QA", "Z100", "ZA103", 3600, "2120", "duct clamp loose, re-secured", cond="LOOSE")
    fleet(dt.date(2025, 8, 8), "904QA", "Z100", "ZA103", 3600, "2120", "duct clamp loose, re-secured", cond="LOOSE")
    # placeholder serials: two aircraft, not one; and a report with no registration and no serial names no unit
    fleet(dt.date(2024, 10, 1), "905QA", "Z100", "UNKNOWN", 7000, "2810", "fuel quantity gauge erratic, replaced")
    fleet(dt.date(2024, 10, 2), "906QA", "Z100", "UNKNOWN", 7100, "2810", "fuel quantity probe wet, replaced")
    fleet(dt.date(2024, 10, 3), "OPXB", "Z100", "NA", 7200, "2810", "fuel vent check valve stuck, replaced")
    # one wild hour reading among good ones: only it is off the unit's line
    for k, (d, h) in enumerate([(dt.date(2025, 1, 5), 1000), (dt.date(2025, 2, 5), 9989946),
                                (dt.date(2025, 3, 5), 1100), (dt.date(2025, 4, 5), 1200)]):
        fleet(d, "907QA", "Z100", "ZA107", h, "3010", f"wing deice boot torn, patched, report {k}")
    # a fleet-coded report whose serial is the other make's: not this fleet
    fleet(dt.date(2024, 7, 7), "530QB", "Z100", "RJ130", 11000, "3400", "ahrs fail, replaced computer")
    paths = []
    for y, rows in years.items():
        p = tmp / f"SDR-{y}.csv"
        with open(p, "w", newline="") as fh:
            w = csv.DictWriter(fh, COLS)
            w.writeheader()
            w.writerows(rows)
        paths.append(p)
    return tmp, paths


def _corpus(tmp: Path, paths: list[Path]) -> Path:
    srcs = []
    for p in paths:
        b = p.read_bytes()
        srcs.append({"id": f"sdr-{p.stem[-4:]}", "file": p.name, "handling": "public", "title": p.stem, "url": f"https://example.test/{p.name}",
                     "retrieved_at": "2026-11-28T00:00:00Z", "bytes": len(b), "sha256": hashlib.sha256(b).hexdigest()})
    cfg = {"corpus_id": "hist-test", "pack_id": "hist-test", "version": "2026.11.28-1", "publisher": "test",
           "license": "public-domain-us-gov", "license_basis": "test", "attribution": "test", "sources": srcs,
           "derived_source": {"id": "derived", "title": "Tables counted from the reports"},
           "coded": {"system": ["JASCCode"], "part_name": ["PartName"], "condition": ["PartCondition"],
                     "control": ["OperatorControlNumber"], "coded_extra": ["AircraftTotalCycles"]},
           "fleet": {"id": "acme", "name": "ACME Z", "makes": ["ACME"],
                     "series": [{"id": "z-100", "name": "Z100 series", "designators": ["Z100", "Z100B"]},
                                {"id": "z-200", "name": "Z200 series", "designators": ["Z200"]}],
                     "windows_days": [30, 60, 90], "windows_hours": [25, 50, 100]},
           "narrative": {"author": {"backend": "deterministic", "model": "rules"}, "sample": 5, "seed": 1, "batch": 5}}
    c = tmp / "corpus.yaml"
    c.write_text(yaml.safe_dump(cfg))
    return c


def test_history_from_an_export_units_rescue_duplicates_repeats(tmp_path):
    from harvest_pipeline.maint.history import run
    src, paths = _export(tmp_path / "src")
    res = run(_corpus(tmp_path, paths), src, log=None)
    s = res["summary"]
    assert s["one_map"] and s["map"]["unit"] == "RegistryNNumber" and s["map"]["unit_alt"] == "AircraftSerialNumber"
    assert s["map"]["model"] == "AircraftModel" and s["map"]["hours"] == "AircraftTotalTime"
    by = {r.text: r for r in res["reports"]}
    a = by["gear actuator cracked, replaced"].unit
    assert by["duct leaking, clamp replaced"].unit == a                       # operator code in the field: by serial
    assert "registration_invalid" in by["duct leaking, clamp replaced"].flags
    assert by["windshield cracked, replaced p/n 101-120122-15"].designator == "Z100B"    # "Z100BACME"
    assert by["engine chip light, removed chip detector"].rescued                       # filed under another make
    assert by["engine chip light, removed chip detector"].series == "z-200"
    assert by["LH MLG support bracket cracked, replaced"].unit == by["duct clamp loose, re-secured"].unit  # re-registered
    assert by["RH MLG support bracket cracked, replaced"].decision != "reject"           # LH and RH: two findings
    dup = [r for r in res["reports"] if r.text == "duct clamp loose, re-secured"]
    assert sorted(r.decision for r in dup) == ["accept", "reject"]
    assert by["ahrs fail, replaced computer"].decision == "reject"                       # its serial is RJ's
    assert "repeat_30d" in by["gear actuator cracked again, replaced"].flags
    assert "repeat_25h" not in by["gear actuator cracked again, replaced"].flags          # 30 h apart
    assert "repeat_50h" in by["gear actuator cracked again, replaced"].flags
    assert s["repeats"]["system"]["30d"]["repeats"] == 2    # gear actuator, de-ice boot; LH and RH the same day not
    assert s["repeats"]["same_day_same_system_reports"] == 2
    fm = {(m["equip_id"], m["system"]): m for m in res["modes"]}
    assert fm[("z-100", "3230")]["count"] == 2 and fm[("z-100", "3230")]["title"].startswith("JASC 3230: ACTUATOR")
    q = res["quality"]
    assert q["part_number_coded_vs_narrative_fleet"]["printed_other_format"] == 1
    assert q["missing_all"]["PartNumber"]["placeholder"] > 0.5
    fuel = {r.text.split(",")[0]: r for r in res["reports"] if r.system == "2810"}
    assert fuel["fuel quantity gauge erratic"].unit != fuel["fuel quantity probe wet"].unit   # UNKNOWN is no serial
    assert fuel["fuel vent check valve stuck"].decision == "reject"
    wild = sorted((r.hours, "hours_off_line" in r.flags) for r in res["reports"] if r.system == "3010")
    assert wild == [(1000, False), (1100, False), (1200, False), (9989946, True)]
    assert all(len(r.notes) == len(set(r.notes)) for r in res["reports"])          # each note once
    reg = {x["asset_id"]: x for x in res["registry"]["assets"]}
    assert reg["N901QA"]["hours"] == 5800 and len(reg["N901QA"]["events"]) == 4


def test_history_refuses_a_changed_source_and_builds_a_pack(tmp_path):
    from harvest_pipeline.maint.history import build_pack, load_cfg, run
    src, paths = _export(tmp_path / "src")
    corpus = _corpus(tmp_path, paths)
    res = run(corpus, src, log=None)
    out = tmp_path / "pack"
    built = build_pack(res["cfg"], res["files"], res["stats"], res["reports"], res["history"], res["modes"], out,
                       harvest=None, pubkey=None, log=None)
    db = sqlite3.connect(built["pack"]["path"])
    assert db.execute("SELECT COUNT(*) FROM history").fetchone()[0] == len(res["history"])
    assert db.execute("SELECT COUNT(*) FROM failure_mode").fetchone()[0] == len(res["modes"])
    tables = dict(db.execute("SELECT table_id, title FROM ref_table"))
    assert set(tables) == {"jasc-codes", "model-designators"}
    cells = [json.loads(c) for (c,) in db.execute("SELECT cells FROM ref_row WHERE table_id='jasc-codes'")]
    assert all("title" not in c for c in cells) and any(c.get("parts_reported") for c in cells)
    meta = dict(db.execute("SELECT key, value FROM pack_meta"))
    assert meta["license"] == "public-domain-us-gov" and meta["min_reader"] == "2"
    eq = dict(db.execute("SELECT equip_id, parent_id FROM equipment"))
    assert eq["z-100.z100"] == "z-100" and eq["z-100"] == "acme"
    paths[0].write_text(paths[0].read_text().replace("cracked", "crackd", 1))
    with pytest.raises(SystemExit, match="SHA-256"):
        run(load_cfg(corpus)["_dir"] / "corpus.yaml", src, log=None)


def test_designators_registrations_and_part_number_formats():
    from harvest_pipeline.maint.history import part_number_formats, strip_make, valid_registration
    assert strip_make("200CBEECH", "BEECH") == "200C" and strip_make("300BEECH", "BEECH") == "300"
    assert strip_make("400ARAYTHEON", "RAYTHN") == "400A" and strip_make("TEXTRON700", "TEXTRN") == "700"
    assert strip_make("B200GT", "BEECH") == "B200GT"
    assert valid_registration("901QA") and valid_registration("N76") and not valid_registration("OPXA")
    assert not valid_registration("ZA101") and not valid_registration("12IO")
    import collections
    f = part_number_formats(collections.Counter({"101-120122-15": 2, "10112012215": 3, "ABC1234": 1}))
    assert f["numbers_written_several_ways"] == 1 and f["reports_carrying_them"] == 5


@pytest.mark.skipif(not os.environ.get("HARVEST_BIN") or not os.path.exists(os.environ.get("HARVEST_BIN", "")),
                    reason="needs HARVEST_BIN")
def test_history_pack_verifies_and_reads_in_the_core(tmp_path, monkeypatch):
    """The core's own validation of the pack (reference tables verbatim, history and failure modes) and a read."""
    import base64
    import subprocess
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
    from harvest_pipeline.maint.history import build_pack, run
    from harvest_pipeline.sign import public_raw
    key = Ed25519PrivateKey.generate()
    kf = tmp_path / "k.pem"
    kf.write_bytes(key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                                     serialization.NoEncryption()))
    monkeypatch.setenv("HARVEST_SIGNING_KEY_FILE", str(kf))
    pub = tmp_path / "k.pub"
    pub.write_text(base64.b64encode(public_raw(key.public_key())).decode())
    src, paths = _export(tmp_path / "src")
    res = run(_corpus(tmp_path, paths), src, log=None)
    out = tmp_path / "pack"
    built = build_pack(res["cfg"], res["files"], res["stats"], res["reports"], res["history"], res["modes"], out,
                       harvest=os.environ["HARVEST_BIN"], pubkey=str(pub), log=None)
    assert built["verify"]["ok"] and not built["verify"]["graph"]["violations"]
    assert built["verify"]["graph"]["counts"]["tables"] == 2
    r = subprocess.run([os.environ["HARVEST_BIN"], "verify", str(out), "--pubkey", str(pub)], capture_output=True,
                       text=True)
    assert r.returncode == 0, r.stderr
