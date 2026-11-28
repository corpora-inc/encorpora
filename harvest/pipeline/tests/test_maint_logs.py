"""Maintenance logs: a source's house style induced from the source itself, records read by element,
units, dates and slips resolved only on evidence."""

from __future__ import annotations

import datetime as dt
from types import SimpleNamespace

import pytest


def test_log_columns_induced_and_refused():
    from harvest_pipeline.maint.logschema import SourceNotUnderstood, induce_columns
    fleet = SimpleNamespace(assets={"SV-201": {"serial": "1202"}, "SV-202": {"serial": "1023"}},
                            parts={"40-1234-5": "Filter"})
    rows = [{"Date": "7/2/24", "Unit #": "201", "Complaint": "overheats", "Fix": "replaced thermostat",
             "Part #": "40-1234-5", "Hrs": "5,697"},
            {"Date": "7/13/24", "Unit #": "sv202", "Complaint": "no crank", "Fix": "charged the battery", "Part #": "",
             "Hrs": "5344"}]
    cmap, rep = induce_columns(list(rows[0]), rows, fleet)
    assert cmap["date"] == "Date" and cmap["date_format"] == "%m/%d/%y" and cmap["unit"] == "Unit #"
    assert cmap["hours"] == "Hrs" and cmap["part"] == "Part #" and cmap["symptom"] == "Complaint"
    with pytest.raises(SourceNotUnderstood):
        induce_columns(["a", "b"], [{"a": "x", "b": "y"}], fleet)


def test_log_entries_dates_and_units_from_free_text():
    from harvest_pipeline.maint.logschema import entries, parse_date, unit_index, units_in
    idx = unit_index({"SV-207": {"serial": "1050"}, "SV-212": {"serial": "2001"}})
    aar = ("SITE VISIT REPORT\nVISIT, 13APR26 - 22APR26\n\n2. Findings.\n"
           "   a. Day 2: SV-207 (no start). Hour meter read 8116.\n   b. Day 6: sv 212 (low battery).\n")
    e = entries(aar, idx)
    assert [parse_date(x[3]) for x in e] == [dt.date(2026, 4, 14), dt.date(2026, 4, 18)]
    shift = "== 10JUL24 NIGHT ==\n1810  SV-207 cranks no start. 5718 hrs. - JC\n2200  SV-212 oil leak\n"
    assert [x[3] for x in entries(shift, idx)] == ["10JUL24", "10JUL24"]
    assert units_in("UNIT ¢V-212 HRS 1050", idx) == [("¢V-212", "SV-212")]   # damaged prefix; 1050 is hours



def test_unit_typos_need_exactly_one_unit():
    from harvest_pipeline.maint.logschema import typo_candidates, unit_index
    idx = unit_index({"SV-207": {}, "SS-215": {}, "SV-230": {}, "SV-213": {}})
    assert typo_candidates("SV-2O7", idx) == ["SV-207"]          # O for 0
    assert typo_candidates("S5-215", idx) == ["SS-215"]          # 5 for S
    assert typo_candidates("SV 2300", idx) == ["SV-230"]         # a digit written twice
    assert typo_candidates("SV-308", idx) == []                  # not one slip from any unit


def test_structured_log_sources_one_record_per_element():
    from harvest_pipeline.maint.logstruct import (delimited_records, header_date, json_records, local_date,
                                                   partial_date, xml_records)
    j = json_records('{"log": "1", "unit": {"sn": "9009"}, "items": [{"text": "A"}, {"text": "B"}]}\n'
                     '{"log": "2", "unit": {"sn": "9010"}}\n')
    assert len(j) == 2 and j[0][1]["unit.sn"] == "9009" and j[0][1]["items[].text"] == "A; B" and j[1][0] > 0
    x = xml_records('<E><Rec no="1"><Machine serial="9009"/><Gauge type="HRS" value="12.5"/><Complaint>hot</Complaint>'
                    '</Rec><Rec no="2"><Machine serial="9010"/></Rec></E>')
    assert len(x) == 2 and x[0][1]["Gauge[HRS]@value"] == "12.5" and x[0][1]["Machine@serial"] == "9009"
    d = delimited_records("LOG TITLE\t\t\nUNIT\t\tDATE\nFleet no\tS/N\tdd/mm/yy\nUNIT 23\t52015\t05/05/24\n"
                          "UNIT 03\t5033\t06/05/24\n")
    assert len(d) == 2 and d[0][1]["UNIT / Fleet no"] == "UNIT 23" and d[0][1]["DATE / dd/mm/yy"] == "05/05/24"
    import datetime as _dt
    assert local_date("2024-05-08T23:30:00Z", _dt.timedelta(hours=1)) == "2024-05-09"   # after local midnight
    assert local_date("2024-05-08T23:30:00+01:00", None) == "2024-05-08"
    a = header_date("From: x\nDate: Sat, 18 May 2024 18:25:00 +0800\n")
    assert a == _dt.date(2024, 5, 18) and partial_date("- UNIT 14: 18/5 0650", a) == _dt.date(2024, 5, 18)


def test_role_induction_counts_every_record():
    from harvest_pipeline.maint.logschema import induce_columns
    fleet = SimpleNamespace(assets={"SV-201": {"serial": "1202"}, "SV-202": {"serial": "1023"}}, parts={})
    rows = [{"raised": "2024-05-0%dT10:00:00+01:00" % (k + 1), "due": "", "unit": "SV-201", "hrs": "45%d0.0" % k,
             "time": "2345"} for k in range(5)]
    rows[0]["due"] = "2024-06-01"
    cmap, _ = induce_columns(list(rows[0]), rows, fleet)
    assert cmap["date"] == "raised"            # a column most records leave empty does not read as the date
    assert cmap["hours"] == "hrs"              # "2345" in every record is a time of day, not a meter reading


# ---- a public multi-fleet export (the shape of a national defect-report file; all values synthetic) ----
def _export_rows(n_units: int = 40, per_unit: int = 6) -> list[dict]:
    """Rows shaped like a national defect-report export: a registration and a serial per aircraft (the serial
    mostly a bare number, constant per aircraft), an event date and a later submission stamp with
    fractional seconds, total hours (varying width) and cycles, a four-digit system code and a zero-padded
    office number (codes, not meters), part numbers with placeholders, a part location and an L/R flag."""
    import random
    rnd = random.Random(7)
    rows = []
    for u in range(n_units):
        reg = f"{100 + u * 7}{'ABCDEFGHJK'[u % 10]}{'XYZ'[u % 3]}"
        serial = str(rnd.choice([4, 5]) and rnd.randint(300, 99999)) if u % 4 else f"ZZ-{u + 10}"
        hours = rnd.randint(800, 60000)
        for k in range(per_unit):
            hours += rnd.randint(20, 400)
            day = dt.date(2024, 1, 1) + dt.timedelta(days=rnd.randint(0, 360))
            rows.append({
                "ControlNo": f"OPX{2024}{u:03d}{k:03d}{rnd.randint(0, 9999):04d}",
                "EventDate": day.strftime("%m/%d/%Y"),
                "SubmittedAt": (day + dt.timedelta(days=rnd.randint(1, 40))).strftime("%Y-%m-%dT%H:%M:%S.123-05:00"),
                "OfficeNo": f"{rnd.choice([3, 6, 9, 21, 27, 29]):02d}",
                "SystemCode": rnd.choice(["3230", "3260", "5610", "2120", "7200", "2435"]),
                "RegistryNNumber": reg, "AircraftMake": ["ACME", "ZEPHYR"][u % 2],
                "AircraftModel": ["Z100", "Z200A", "ZX9"][u % 3], "AircraftSerialNumber": serial,
                "AircraftTotalTime": str(hours), "AircraftTotalCycles": str(hours // 2 + k),
                "PartName": rnd.choice(["ACTUATOR", "SKIN", "VALVE", "UNKNOWN"]),
                "PartNumber": rnd.choice(["UNKNOWN", "NA", f"10-{rnd.randint(1000, 9999)}-{k}", f"{rnd.randint(100000, 999999)}"]),
                "PartSerialNumber": rnd.choice(["", "NSN", f"S{rnd.randint(100, 999)}"]),
                "PartLocation": rnd.choice(["ZONE 200", "LH WING", "CABIN", "NOSE GEAR"]),
                "WingStationFromSide": rnd.choice(["", "", "", "", "", "", "", "", "", "L", "R"]),
                "Discrepancy": f"during inspection found the part cracked near station {rnd.randint(1, 900)}; "
                               f"replaced it and the ops check was good, report {k}"})
    return rows


def test_open_fleet_export_roles_induced_from_shape_and_unit_consistency():
    from harvest_pipeline.maint.logschema import induce_columns
    rows = _export_rows()
    cmap, rep = induce_columns(list(rows[0]), rows, SimpleNamespace(assets={}, parts={}))
    assert cmap["date"] == "EventDate" and cmap["date_format"] == "%m/%d/%Y"
    assert rep["date_entered"]["columns"] == ["SubmittedAt"]          # parses as well, comes after the event
    assert cmap["unit"] == "RegistryNNumber"                          # lettered ids beat bare-number serials
    assert cmap["unit_alt"] == "AircraftSerialNumber"                 # constant per unit
    assert cmap["hours"] == "AircraftTotalTime"                       # not the system code, office or cycles
    assert cmap["part"] == "PartNumber"                               # not PartSerialNumber, not PartTotalTime
    assert cmap["make"] == "AircraftMake" and cmap["model"] == "AircraftModel"
    assert cmap["symptom"] == "Discrepancy"
    assert "station" not in cmap                                      # PartLocation is the part's; L/R is a flag


def test_registry_covering_few_records_of_a_mixed_file_is_confirmed_not_refused():
    from harvest_pipeline.maint.logschema import SourceNotUnderstood, induce_columns
    rows = _export_rows()
    mine = {f"N{r['RegistryNNumber']}": {"serial": r["AircraftSerialNumber"]} for r in rows[:30:6]}   # 5 of 40 units
    cmap, rep = induce_columns(list(rows[0]), rows, SimpleNamespace(assets=mine, parts={}))
    assert cmap["unit"] == "RegistryNNumber" and "registry names" in rep["unit"]["by"]
    with pytest.raises(SourceNotUnderstood):            # a registry naming none of the records' units: refused
        induce_columns(list(rows[0]), rows, SimpleNamespace(assets={"QQ-1": {}, "QQ-2": {}}, parts={}))


def test_header_words_are_words_and_placeholders_are_missing():
    from harvest_pipeline.maint.logschema import header_has, header_tokens, is_null
    assert header_tokens("RegistryNNumber") == ["registry", "n", "number"]
    assert header_tokens("JASCCode") == ["jasc", "code"]
    assert not header_has("Standby", ("by",)) and header_has("Done By", ("by",))
    assert header_has("ENGHOURS", ("hours",)) and header_has("Part P/N", ("p/n",))
    assert not header_has("ReceivingDistrictOffice", ("rect",))
    assert all(is_null(x) for x in ("UNKNOWN", "N/A", "none", "NOT REPORTED", "NSN", "", "  "))
    assert not any(is_null(x) for x in ("0", "NA-1234", "UNKNOWN VALVE"))


def test_registry_callers_keep_their_dates_technicians_and_padded_meters():
    """Review findings: an in-service date every record of a unit repeats is not the event's date; a
    technician column of many names, or one most records leave empty, is still the technician; an hour meter
    written with leading zeros is a meter, not a code."""
    from harvest_pipeline.maint.logschema import induce_columns
    units = [f"SV-{200 + u}" for u in range(8)]
    fleet = SimpleNamespace(assets={u: {} for u in units}, parts={})
    rows = []
    for k in range(100):
        u = units[k % 8]
        rows.append({"Date": f"{1 + k % 12}/{1 + k % 27}/24", "Unit": u, "InServiceDate": f"1/{1 + k % 8}/19",
                     "Complaint": f"note {k}", "Technician": f"Tech Name{k % 30}" if k % 4 == 0 or k < 60 else "",
                     "Hrs": f"{300 + 13 * k:05d}"})
    cmap, rep = induce_columns(list(rows[0]), rows, fleet)
    assert cmap["date"] == "Date"                          # InServiceDate is constant per unit
    assert cmap["tech"] == "Technician"
    assert cmap["hours"] == "Hrs"                          # "00300": a meter with leading zeros
