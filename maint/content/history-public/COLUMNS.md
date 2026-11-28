# Service Difficulty Reports: what each column holds

The FAA publishes no layout for these files. This reading comes from the header row and the data:
all seven files (2020 to 2026, 430,448 reports), each with the same 76 columns in the same order.
"Filled" is the share of reports with any value. Placeholders such as `UNKNOWN`, `NONE`, `NA` and `NSN`
count as filled here; `quality.json` from a build reports them separately. Evidence for a code letter
lists the narrative words most over-represented among reports with that code (lift over all reports).
Confidence:

- **high**: the values and the narratives agree, and nothing contradicts the reading;
- **medium**: the reading fits the values, but the data cannot confirm what the export calls it;
- **low**: a guess from the column name.

The pipeline induces nine roles from the data itself (marked *role*). The corpus names four more
(marked *coded*), because the logs have no role for them.

## The report

| Column | Filled | What it holds | Evidence | Confidence |
|---|---|---|---|---|
| OperatorControlNumber | 100% | The submitter's own report number. | Unique per report. Mixes an operator prefix, a date and a sequence number. *coded* (control). | high |
| DifficultyDate | 100% | The date the difficulty occurred or was found, as `MM/DD/YYYY`. | Every value parses in one format and falls in its file's year. It comes before SubmissionDate except on 78 of 430,448 reports (impossible, flagged). *role* (date). | high |
| SubmissionDate | 100% | When the report was submitted, as an ISO stamp with milliseconds and a UTC offset. | It parses as well as DifficultyDate but always comes later (median 3 days for the King Airs). The induction reports it as `date_entered`. | high |
| OperatorDesignator | 98.1% | The operator's four-character designator. | 514 values, mostly ending in A. The largest operators file the most reports. | medium |
| SubmitterDesignator | 98.5% | The designator of whoever submitted the report. | Equals OperatorDesignator on almost every row. | medium |
| SubmitterTypeCode | 100% | The kind of submitter, one letter. | A on 93% of reports, with airline types. E and B go with business-aviation and repair-station wording. D and C go with FACTORY and MAGNETO wording. | low (letters other than A) |
| ReceivingRegionCode | 100% | The FAA region that received the report. | Eleven two-letter values (SW, SO, NM, GL, CE, EA, WP, AL, NE, WA, FS). The words in its reports follow the operators based there. | medium |
| ReceivingDistrictOffice | 100% | The receiving office's number within the region. | 44 two-digit, zero-padded values. The induction reads it as a code, not a meter. | medium |
| SDRType | 100% | The kind of report: A or G. | G reports come from Cessna, Piper, Bolkow and helicopters, with PILOT, HAD and REPORTED wording. A reports come from airline types. A reads as air carrier, G as general aviation. | medium |
| JASCCode | 100% | The aircraft system as a four-digit JASC code. | 525 values, always four digits, the same code on many aircraft. It agrees with the narrative's subject (`narrative-compare.json`). No column gives the codes' titles. *coded* (system). | high (code); no titles in data |
| NatureOfConditionA/B/C | 100% / 2.0% / 0.3% | The nature of the condition, one letter; B and C add more. | O on 79% of reports, the structural findings. J: MESSAGE, ILLUMINATED, CAUTION. L: BATTERY, INOPERATIVE. B: SMELL, ODOR, FUME. N: FIRE, WARNING, DETECTOR. K: LEAKING, HYDRAULIC, FLUID. E: VIBRATION. C: BIRD, STRIKE, DEBRIS. M: OVERHEAT, HEAT. Y: SHUTDOWN, FAILURE. A: FLAMES, EXTINGUISHER. X: FLAMEOUT, RELIGHT. D: MISSING, DEPARTED, SEPARATED. | medium |
| PrecautionaryProcedureA/B/C/D | 100% / 1.0% / 0.2% / 0.2% | The precautionary procedure taken, one letter; B to D add more. | K on 80% of reports, inspection findings with no procedure. A: DECLARED, LANDED, DIVERTED. C: REJECTED, ABORTED, KNOTS. D: TAXI, BLOCK, START. B: ALTITUDE, PRESSURIZATION, MASKS. E: SHUTDOWN, SHUT. L: APPROACH, MISSED. F: DISCHARGED, BOTTLES, EXTINGUISHER. J: DUMPED. O: other. | medium |
| StageOfOperationCode | 100% | The stage of operation, two letters. | IN: inspection findings (CORRODED, CRACKED). TX: TAXI. CL: CLIMB, TAKEOFF. CR: CRUISE. DE: DESCENT. AP: APPROACH. LD: LANDING. TO: ROLL, REJECTED. HO: HOVER (helicopters). NR and UK carry no stage wording (not reported, unknown). | high (words); medium (IN, NR, UK, AA, EX) |
| HowDiscoveredCode | 100% | How the condition was found. | D: PENETRANT, FPI. B: BORESCOPE. M: MAGNETIC, PARTICLE, NDI. U: ULTRASONIC. E: EDDY. T: THERMOGRAPHY, TRAPPED. C: BATTERY, CAPACITY (functional checks). O: FIM, MESSAGE (in operation). V: CORRODED, FUSELAGE, BASE (inspection). 9 and X have no clear wording. | high (D, B, M, U, E); medium (others) |
| Discrepancy | 100% | The free-text narrative: what was found and what was done. | Mechanics' and pilots' writing, often with the corrective action and manual references. Carriage returns occur inside quoted values (about 1,900 per year in 2020). *role* (symptom). | high |

## The aircraft

| Column | Filled | What it holds | Evidence | Confidence |
|---|---|---|---|---|
| RegistryNNumber | 99.5% | The US registration without its leading N. | Identifier-shaped, and it recurs on many reports of one aircraft. Its serial is constant within it. 11 King Air rows hold something else: an operator code or a serial. *role* (unit). | high |
| AircraftMake | 99.9% | The make, as an abbreviation of at most six letters (BEECH, RAYTHN, CNDAIR). | 124 values; a label. *role* (make). | high |
| AircraftModel | 99.8% | The model designator with punctuation removed. Sometimes the make is run into it (`300BEECH`, `200RAYTHEON`, `TEXTRON700`). Sometimes it carries a wildcard (`A300*`) or two designators run together (`B300B350C`). | 1,098 values. The make-echo is removed by rule (`strip_make`), and `quality.json` lists malformed values. *role* (model). | high |
| AircraftSerialNumber | 99.7% | The aircraft's serial number, without its dash. The King Air prefixes are BB, BL, BY, BZ, BC and BP (200 series) and FA, FF, FL and FM (300/350 series). | Constant per registration. Each prefix's series is counted from the data (`serial_prefixes` in `quality.json`). A few rows drop the prefix or carry another model's. *role* (unit_alt). | high |
| AircraftTotalTime | 99.0% | Airframe total time in hours. | Numbers of varying width that rise between one aircraft's reports. Among the King Airs, 1 reading disagrees with most of its aircraft's others, and 2 pairs of readings contradict each other. 172 values exceed 200,000 h, the most 9,989,946: impossible for any airframe. *role* (hours). | high |
| AircraftTotalCycles | 98.1% | Airframe total cycles (landings). | Numbers that rise between reports and run below total time. The induction reads them as a counter, not hours. | high |
| EngineMake/Model/SerialNumber/TotalTime/TotalCycles | 3.2% / 3.2% / 1.6% / 1.4% / 1.2% | The engine's identity and times, when the report concerns an engine. | Engine maker abbreviations (CFMINT, GE, PWA, IAE) with their engine models. | high |
| PropellerMake/Model/SerialNumber/TotalTime/TotalCycles | 0.1% or less | The propeller's identity and times. | Propeller makers (HARTZL, MCAULY). | high |

## The part

| Column | Filled | What it holds | Evidence | Confidence |
|---|---|---|---|---|
| PartMake | 39.8% | The part's maker, usually the airframe maker. | Same vocabulary as AircraftMake. | high |
| PartName | 100% | The part's name in capitals. | 1,783 values. NONE (26,000) and UNKNOWN (25,000) stand in for missing. *coded* (part_name). | high |
| PartNumber | 47.5% | The part number with punctuation removed. | No coded value has a dash. Of the 198 King Air reports with a coded part number, 28 (14%) print the same number in the narrative with its dashes (`101-120122-15` coded as `10112012215`); 170 do not print it. UNKNOWN and NA are placeholders. *role* (part). | high |
| PartSerialNumber | 10.6% | The part's serial number. | NA, NSN, UNK, NOTREPORTED and NOTENTERED are placeholders. | high |
| PartCondition | 100% | The condition found, as a word (CORRODED, CRACKED, INOPERATIVE, LEAKING). | 362 values. UNKNOWN and NONE are placeholders. *coded* (condition). | high |
| PartLocation | 90.9% | Where the part is on the aircraft, in free text (ZONE 200, LH WING). | 26,001 values. This is the part's location, not a maintenance station. Before this change the induction took it for the station. | high |
| PartTotalTime, PartTotalCycles, PartTimeSince | 7.5% / 6.9% / 6.0% | The part's times; time since an event. | Numbers. | high |
| PartSinceCode | 6.4% | What PartTimeSince counts from: R, O or I (stray 0 and 9). | R, O and I match the usual repair, overhaul and inspection, but the data cannot confirm the letters. | low |
| Component… (ten columns) | 0.5% to 2.7% | The same fields for a component, the assembly the part belongs to. | ComponentName: FLAP, ENGINE, APU. | medium |

## Structural location of a finding

| Column | Filled | What it holds | Evidence | Confidence |
|---|---|---|---|---|
| FuselageStationFrom/To | 15.1% / 8.7% | Fuselage station range (inches, or a frame such as FR 70). | Numbers and frame labels. These are the airframe's coordinates, not a maintenance station: no station role. | high |
| StringerFrom/To with …Side | 3% to 6% | Stringer number range and side, L or R. | Small integers with L/R. | high |
| WingStationFrom/To with …Side | 1% to 2% | Wing station range or rib (RIB 10) and side. | | high |
| ButtLineFrom/To with …Side, WaterLineFrom/To | 1% to 7% | Butt-line and water-line coordinates. | | high |
| CrackLength, NumberOfCracks | 1.6% / 3.5% | Crack length (inches, three decimals) and count. | | high |
| CorrosionLevel | 9.7% | Corrosion level 1, 2 or 3. | Level 2 on 99.6% of filled values. CORROSION appears in 77% of their narratives. | high |
| StructuralOther | 2.3% | Free text: task references, sometimes a date. | ESM TASK # …, 1/9/2020. | medium |

## What the export does to values

- **Identifiers lose their punctuation.** Coded models, serials and part numbers lose dashes, slashes and
  spaces. Registrations lose the leading N. Narratives keep the printed form.
- **Placeholders fill empty fields.** Placeholders are written in place of missing values: UNKNOWN, NONE, NA, NSN, UNK, NOTREPORTED,
  NOTENTERED.
- **Models can carry wildcards.** 11,547 model values carry an asterisk (`A300*`, `SA227*`): a family, not a
  designator.
- **Some characters are damaged.** Non-ASCII characters (Ï, Â) appear inside a few identifiers. `quality.json` counts
  them per column.
- **Records span lines.** Quoted narratives carry CRLF line breaks, so a record can span several physical
  lines. A line-by-line reader splits those records; a CSV reader does not.
- **Files hold reports by event year.** Every difficulty date falls in its file's year; submission can come later.
