"""Documentation sources (reStructuredText), parameter definitions and the firmware's own messages -> a pack."""

from __future__ import annotations

import json
import re
import sqlite3
import textwrap
from pathlib import Path

import pytest

from harvest_pipeline.maint import docs, firmware as fw, params, rst, tables
from harvest_pipeline.pack import write_pack
from harvest_pipeline.stage import Stage

PAGE = textwrap.dedent("""\
    .. _arming-page:

    [copywiki destination="rover,copter"]

    ======
    Arming
    ======

    The vehicle refuses to arm while a check fails. See :ref:`accel calibration <common-accel>` and
    :ref:`arming-page`, ``ARMING_CHECK`` and `the forum <https://discuss.example>`__.

    .. warning:: Never disable the checks.
       Doing so risks the vehicle.

    Checks
    ======

    #. Connect the autopilot.
    #. Try to arm. [site wiki="copter"]Copter only.[/site][site wiki="rover"]Rover only.[/site]

    - If the motor does not spin at full speed try lowering :ref:`SERVO3_MIN <SERVO3_MIN>`.
    - If one of the bars moves in the wrong direction, reverse the channel.
    - If set to 3, the offsets will be learned.

    In firmware versions 4.5 or later, the output is set by BRD_IO_DSHOT.

    .. table:: Failure Messages

        ===================== ====================== ========================
        Message               Cause                  Solution
        ===================== ====================== ========================
        Compass X not healthy Compass X is not       Check the connection.
                              providing data
        Can't check rally     No position yet        Wait outdoors
        ===================== ====================== ========================

    .. note::

       Notes collapse.

    Signal problems
    ===============

    Contributing factors to that are:

    - Long wiring runs
    - Heavy ESC input load

    Possible Solutions:
    -------------------

    - use shorter wiring
    - add buffers
    """)


def test_site_rules_and_rendering():
    assert rst.copy_targets(PAGE) == {"rover", "copter"}
    assert rst.copy_targets("no header") == {"copter", "plane", "rover", "sub"}
    text = rst.for_site(PAGE, "rover")
    assert "Rover only." in text and "Copter only." not in text and "copywiki" not in text
    labels = rst.labels_in(text)
    assert labels == {"arming-page": "Arming"}
    blocks, dropped = rst.parse(text, labels)
    para = blocks[1].text
    # roles keep their visible text; a bare label renders as its section title; quotes are typeset
    assert para == ("The vehicle refuses to arm while a check fails. See accel calibration and Arming, ARMING_CHECK "
                    "and the forum.")
    warn = [b for b in blocks if b.adm == "warning"]
    assert [b.text for b in warn] == ["Never disable the checks. Doing so risks the vehicle."]
    items = [b for b in blocks if b.kind == "item"]
    assert [b.enum for b in items[:2]] == [True, True] and items[0].list_id != items[2].list_id
    tab = next(b for b in blocks if b.kind == "table")
    assert tab.caption == "Failure Messages" and tab.header == [["Message", "Cause", "Solution"]]
    assert tab.rows[0] == ["Compass X not healthy", "Compass X is not providing data", "Check the connection."]
    assert tab.rows[1][0] == "Can’t check rally"
    assert [b.level for b in blocks if b.kind == "heading"] == [1, 2, 2, 3]     # over+underline is its own style


def test_smart_quotes():
    assert rst.smart_quotes('the "y" and can\'t') == "the “y” and can’t"
    assert rst.inline("``don't touch``", {}) == "don't touch"


def test_decisions_split_where_the_instruction_starts():
    d = docs.split_decision
    assert d("If the motor does not spin at full speed try lowering SERVO3_MIN.") == \
        ("the motor does not spin at full speed", "try lowering SERVO3_MIN.")
    assert d("If one of the bars moves in the wrong direction, reverse the channel.") == \
        ("one of the bars moves in the wrong direction", "reverse the channel.")
    assert d("If the motors or steering do not move in the correct direction change the value.")[0] == \
        "the motors or steering do not move in the correct direction"
    assert d("If set to 3, the offsets will be learned.") is None       # not an instruction
    assert d("If you want you can check the value.") is None


def test_version_statements_lead_or_scope_nothing():
    v = docs.version_statement
    assert v("In firmware versions 4.5 or later, the output is set.") == \
        ({"attr": "firmware", "op": "ge", "value": "4.5"}, "firmware versions 4.5 or later")
    assert v("Rover-4.7 (and higher) supports two motors.")[0] == {"attr": "firmware", "op": "ge", "value": "4.7"}
    assert v("For firmware versions prior to 4.5, the outputs differ.")[0]["op"] == "lt"
    assert v("Use the bootloader from firmware 4.5 or higher.") is None              # not leading
    assert v("Prior to 4.5 it was X. In 4.5 and later it is Y.") is None              # both sides of the boundary
    assert v("In Mission Planner 4.5 or later, click.") is None                       # another program's version


def _stage_page(tmp_path):
    stage = Stage(tmp_path / "s.sqlite")
    rec = {"source_id": "arming", "title": "Arming", "publisher": "p", "url": "u", "edition": "e", "retrieved_at": "r",
           "sha256": "0", "media_type": "text/x-rst", "license": "CC-BY-SA-3.0"}
    stage.add_source(rec)
    b = docs.Build(stage)
    mt = {"caption": "Failure Messages", "id_prefix": "pa", "signal_kind": "mavlink.statustext",
          "signal_prefix": ["PreArm: ", "Arm: "]}
    ctx = {"tb": tables.TableBuild(stage, "arming", "pa", "", "mavlink.statustext", ["PreArm: ", "Arm: "]), "rows": []}
    docs.stage_page(b, rec, PAGE, "rover", {}, mt, ctx)
    tables.finish(ctx["tb"], tables.group_rows(ctx["rows"]), {})
    return stage, b, ctx


def test_page_to_pack(tmp_path):
    stage, b, ctx = _stage_page(tmp_path)
    xml = b"""<?xml version="1.0"?><!-- Generated from git tag Rover-4.7.1 (dbe79216) --><paramfile><vehicles>
      <parameters name="Rover"><param humanName="Servo min" name="Rover:SERVO3_MIN" documentation="Minimum PWM."
      user="Standard"><field name="Range">500 2200</field><field name="Units">PWM</field>
      <field name="UnitText">PWM in microseconds</field></param></parameters></vehicles><libraries>
      <parameters name="BRD_"><param humanName="DShot" name="BRD_IO_DSHOT" documentation="Use DShot."><values>
      <value code="0">Disabled</value><value code="1">Enabled</value></values></param></parameters></libraries>
      </paramfile>"""
    prec = {"source_id": "params", "title": "Params", "publisher": "p", "url": "u", "edition": "e", "retrieved_at": "r",
            "sha256": "1", "media_type": "application/xml", "license": "GPL"}
    stage.add_source(prec)
    docs.stage_params(b, prec, xml)
    docs.scope_versions(b)
    docs.decisions(b, {})
    esc = next(n.section_id for n, blk, sid in b.items if blk.kind == "item" and "Connect" in n.own_text)
    docs.ordered_checks(b, {}, (esc, "Connect the autopilot."))
    docs.procedures(b)
    docs.link_params(b)
    for g, host in b.guards:
        stage.conn.execute("INSERT OR IGNORE INTO xref VALUES (?,?,'guards')", (g, host))
        pid = b.prov("xref", f"guard:{g}", {}, [], [])
        stage.conn.execute("INSERT OR IGNORE INTO _row_prov VALUES ('xref', ?, ?)",
                           (json.dumps([g, host, "guards"], separators=(",", ":")), pid))
    docs.write_applic(b)
    for table, row, pid in b.rows:
        stage.insert(table, {**row, "prov_id": pid})
    for pr in b.provs.values():
        stage.add_provenance(pr)
    stage.commit()
    assert b.report["trees"] == {"messages": 0, "decisions": 2, "ordered_checks": 1}
    assert b.report["guards"] == {"warning": 1, "note": 1}
    assert b.report["applic"]["scoped"] == 1 and b.attrs_used == {"firmware"}
    assert b.report["procedures"] == 1 and b.report["procedure_steps"] == 2
    res = write_pack(stage, tmp_path / "pack", "t", "1", "t", None)
    db = sqlite3.connect(res["path"])
    for text, sec in db.execute("SELECT n.text, s.text FROM fault_node n JOIN section s USING (section_id)"):
        assert " ".join(text.split()) in " ".join(sec.split())
    titles = {r[0] for r in db.execute("SELECT title FROM fault_tree")}
    assert "The motor does not spin at full speed" in titles and "Signal problems" in titles
    # ordered checks: each printed cause asked in order, Yes -> the printed remedies, the last No escalates
    chk = db.execute("SELECT n.kind, n.text FROM fault_node n JOIN fault_tree t USING (tree_id) "
                     "WHERE t.title = 'Signal problems' ORDER BY node_id").fetchall()
    assert ("check", "Long wiring runs") in chk and ("action", "use shorter wiring") in chk and \
        any(k == "escalate" for k, _ in chk)
    # the decision names a parameter: a reference requirement to that parameter's row
    req = db.execute("SELECT text, ident FROM requirement WHERE kind='reference'").fetchall()
    assert req == [("SERVO3_MIN", "params-rover#1")]
    cells = json.loads(db.execute("SELECT cells FROM ref_row WHERE table_id='params-rover'").fetchone()[0])
    assert cells["range"] == {"text": "500 to 2200", "min": 500.0, "max": 2200.0, "unit": "PWM"}
    assert db.execute("SELECT kind FROM ref_table WHERE table_id='params-brd'").fetchone()[0] == "parameter"
    steps = db.execute("SELECT text FROM proc_step ORDER BY ord").fetchall()
    assert [x[0] for x in steps] == ["Connect the autopilot.", "Try to arm. Rover only."]
    ap = db.execute("SELECT cond, statement FROM applic").fetchone()
    assert json.loads(ap[0]) == {"attr": "firmware", "op": "ge", "value": "4.5"}
    assert ap[1] == "firmware versions 4.5 or later"
    # the message table: the typeset quote in the documentation matches the plain quote on the wire, and the
    # firmware's Arm: tag (an arming attempt) is accepted
    pat = db.execute("SELECT pattern FROM signal_map WHERE title LIKE 'Can%'").fetchone()[0]
    assert re.match(pat[3:], "Arm: Can't check rally", re.I) and re.match(pat[3:], "PreArm: Can’t check rally", re.I)


FW = {
    "Rover/AP_Arming_Rover.cpp": """
        #include "Rover.h"
        bool AP_Arming_Rover::pre_arm_checks(bool report)
        {
            char failure_msg[50] = {};
            if (!ahrs.pre_arm_check(true, failure_msg, sizeof(failure_msg))) {
                check_failed(report, "AHRS: %s", failure_msg);
            }
        #if APM_BUILD_TYPE(APM_BUILD_ArduCopter)
            check_failed(report, "Copter only %d", 1);
        #else
            check_failed(Check::RC, report, "%s radio min too high", channel_name);
        #endif
            return true;
        }
        """,
    "Rover/Rover.h": "class Rover { AP_AHRS ahrs; };\n",
    "libraries/AP_AHRS/AP_AHRS.h": "class AP_AHRS { };\n",
    "libraries/AP_AHRS/AP_AHRS.cpp": """
        static void helper(char *buf, size_t len, const char *msg) { strncpy(buf, msg, len); }
        bool AP_AHRS::pre_arm_check(bool requires_position, char *failure_msg, uint8_t failure_msg_len) const
        {
            if (!healthy()) {
                hal.util->snprintf(failure_msg, failure_msg_len, "Not healthy");
                return false;
            }
            set_inconsistent("EKF3", "Yaw", failure_msg, failure_msg_len);
            return false;
        }
        void AP_AHRS::set_inconsistent(const char *ekf, const char *angle, char *failure_msg, uint8_t len) const
        {
            hal.util->snprintf(failure_msg, len, "%s %s inconsistent %d deg", ekf, angle, 3);
        }
        """,
}


def test_firmware_messages_and_scoring(tmp_path):
    for rel, text in FW.items():
        p = tmp_path / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(textwrap.dedent(text))
    msgs = {m["format"] for m in fw.extract(tmp_path)}
    # the buffer is followed into the AHRS library and its helper; another vehicle's code is left out
    assert msgs == {"AHRS: Not healthy", "AHRS: EKF3 Yaw inconsistent %d deg", "%s radio min too high"}
    rx = re.compile(fw.regular_form("AHRS: EKF3 Yaw inconsistent %d deg"))
    assert rx.match("PreArm: AHRS: EKF3 Yaw inconsistent 12 deg") and rx.match("Arm: AHRS: EKF3 Yaw inconsistent 3 deg")
    messages = [{"format": f} for f in msgs]
    pats = [{"pattern": tables.pattern_for(t, ["PreArm: ", "Arm: "]), "title": t}
            for t in ("Throttle radio min too high", "Not healthy")]
    ex = {t: tables.examples_for(t, ["PreArm: ", "Arm: "]) for t in ("Throttle radio min too high", "Not healthy")}
    r = fw.verify(messages, pats, ex)
    assert r["exactly_one"] == 1 and r["none"] == 2 and r["stale"] == ["Not healthy"] and r["partial"] == 0
    assert r["produced_by"]["Throttle radio min too high"] == ["%s radio min too high"]


def test_parameter_rows_are_verbatim():
    p = params.Param("BATT_ARM_VOLT", "BATT_", "Arming voltage", "Minimum voltage to arm.", user="Standard",
                     units="V", unit_text="volt", range=("0", "100"), values=[("0", "Disabled")])
    cells, lines = params.row(p)
    text = "\n".join(lines)
    for v in cells.values():
        for t in (v if isinstance(v, list) else [v["text"] if isinstance(v, dict) else v]):
            assert t in text
    p2 = params.Param("X_Y", "X_", "x", "y", range=("-1", "-10"))
    assert params.row(p2)[0]["range"] == {"text": "-1 to -10"}            # printed high to low: no numbers


CORPUS = Path(__file__).resolve().parents[3] / "maint" / "content" / "ardupilot" / "corpus.yaml"


@pytest.mark.skipif(not CORPUS.exists(), reason="the ArduPilot corpus is not in this checkout")
def test_ardupilot_corpus_stages_offline(tmp_path, monkeypatch):
    """The committed pages, parameter file, firmware messages and model cache stage the whole pack with no
    network and no model call, and the signal patterns hold against the firmware."""
    from harvest_pipeline.corpus import load_corpus
    monkeypatch.setenv("HARVEST_HOME", str(tmp_path))
    c = load_corpus(CORPUS)
    stage, b, tbrep, meta, fv, syn = docs.stage_docs(c, tmp_path / "stage.sqlite")
    assert all(r["missing"] == 0 and r["calls"] == 0 for r in syn.values())
    assert b.report["pages"] == 56 and b.report["parameters"] > 5000
    assert tbrep["rows"] == 181 and not tbrep["pattern_collisions"] and not tbrep["pattern_misses"]
    assert fv["before"]["exactly_one"] < fv["after"]["exactly_one"] and fv["after"]["several"] == 0
    assert fv["after"]["exactly_one_rate"] >= 0.6 and fv["after"]["doc_rows_stale"] <= 12
    assert json.loads(meta["signal_pattern_basis"])["verified_against_firmware"] is True
    attrs = {a["id"]: (a["type"], a["source"]) for a in json.loads(meta["attributes"])}
    assert attrs["firmware"] == ("version", "vehicle") and attrs["vehicle_type"] == ("text", "vehicle")
    kinds = {g["id"] for g in json.loads(meta["guard_classes"])}
    assert {"warning", "note", "tip"} <= kinds
    # a troubleshooting row that names a parameter is linked to that parameter's row
    req = stage.conn.execute("SELECT ident FROM requirement WHERE text='BATT_ARM_VOLT'").fetchone()
    assert req and stage.conn.execute("SELECT 1 FROM ref_row WHERE table_id || '#' || ord = ?", req).fetchone()


def test_edge_inputs_do_not_crash():
    # a table directive with no table in it, a header-rows option that is not a number
    blocks, _ = rst.parse(".. table:: X\n\n   just text\n   more text\n\n.. list-table:: Y\n   :header-rows: one\n\n"
                          "   * - a\n     - b\n", {})
    assert [b.kind for b in blocks] == ["table"] and blocks[0].rows == [["a", "b"]]
    # a preprocessor conjunction one of whose terms is another vehicle is decided; malformed ones are not
    assert fw._vehicle_cond(" defined(X) && APM_BUILD_TYPE(APM_BUILD_ArduPlane)", "Rover") is False
    assert fw._vehicle_cond(" APM_BUILD_TYPE(APM_BUILD_Rover) || defined(X)", "Rover") is None
