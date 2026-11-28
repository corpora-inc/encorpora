#!/usr/bin/env python3
"""Snapshot the Rover documentation pages this pack is built from, from a clone of the documentation
repository, into `wiki/` (the files byte for byte, the repository's LICENSE beside them), and write
the corpus's page sources.

  python3 maint/content/ardupilot/snapshot.py ~/.cache/harvest/raw/ardupilot_wiki

Which shared pages the Rover site publishes is the repository's own rule (its update.py copies a
`common/source/docs` page into a site when the page's `[copywiki destination=...]` names the site, or
into copter, plane, rover and sub when it names none); a shared page below that the Rover build does
not copy in is refused. `wiki/labels.json` holds the title of every section label on the Rover site
(how a bare :ref:`label` renders when it points at a page outside this pack).

No image is copied: the image folders carry no license of their own and many hold vendors' product
photographs and screenshots of other software, so none is shipped.
"""

from __future__ import annotations

import hashlib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2] / "harvest" / "pipeline"))
from harvest_pipeline.maint import rst  # noqa: E402

REPO_URL = "https://github.com/ArduPilot/ardupilot_wiki"
SITE = "rover"
# (topic, page): every troubleshooting-relevant page for a boat or rover maintainer
PAGES = [
    ("Arming and pre-arm checks", "common-prearm-safety-checks"),
    ("Arming and pre-arm checks", "arming-your-rover"),
    ("Arming and pre-arm checks", "common-safety-switch-pixhawk"),
    ("Failsafes", "rover-failsafes"),
    ("Failsafes", "common-ekf-inav-failsafe"),
    ("Failsafes", "common-watchdog"),
    ("Mandatory hardware", "rover-code-configuration"),
    ("Mandatory hardware", "common-basic-operation"),
    ("Mandatory hardware", "common-radio-control-calibration"),
    ("Mandatory hardware", "common-accelerometer-calibration"),
    ("Mandatory hardware", "common-rc-transmitter-flight-mode-configuration"),
    ("Mandatory hardware", "rover-first-drive"),
    ("Mandatory hardware", "savetrim"),
    ("Compass and GPS", "common-compass-calibration-in-mission-planner"),
    ("Compass and GPS", "common-compass-setup-advanced"),
    ("Compass and GPS", "common-magnetic-interference"),
    ("Compass and GPS", "common-compassless"),
    ("Compass and GPS", "common-gps-how-it-works"),
    ("Compass and GPS", "common-mounting-the-gps-module"),
    ("Compass and GPS", "common-gps-blending"),
    ("Compass and GPS", "common-gps-ublox-firmware-update"),
    ("Battery and power", "common-power-module-configuration-in-mission-planner"),
    ("Battery and power", "common-analog-current-calibration"),
    ("Battery and power", "common-powering-the-pixhawk"),
    ("Motors, ESCs and servos", "rover-motor-and-servo-configuration"),
    ("Motors, ESCs and servos", "rover-motor-and-servo-connections"),
    ("Motors, ESCs and servos", "rover-motor-thrust-scaling"),
    ("Motors, ESCs and servos", "rover-steering-input-type-and-reversing-behaviour"),
    ("Motors, ESCs and servos", "common-escs-and-motors"),
    ("Motors, ESCs and servos", "common-esc-calibration"),
    ("Motors, ESCs and servos", "common-brushed-motors"),
    ("Motors, ESCs and servos", "common-brushless-escs"),
    ("Motors, ESCs and servos", "common-dshot-escs"),
    ("Motors, ESCs and servos", "common-esc-telemetry"),
    ("Motors, ESCs and servos", "common-esc-issues"),
    ("Motors, ESCs and servos", "common-esc-grounding"),
    ("Motors, ESCs and servos", "common-servo"),
    ("Boats", "boat-configuration"),
    ("Boats", "thrusters"),
    ("Boats", "trolling-motor"),
    ("Boats", "common-torqeedo"),
    ("Boats", "rover-vectored-thrust"),
    ("Boats", "sailboat-configure"),
    ("Logs", "common-when-problems-arise"),
    ("Logs", "common-logs"),
    ("Logs", "common-downloading-and-analyzing-data-logs-in-mission-planner"),
    ("Logs", "common-diagnosing-problems-using-logs"),
    ("Logs", "common-measuring-vibration"),
    ("Firmware", "common-loading-firmware"),
    ("Firmware", "common-loading-firmware-onto-pixhawk"),
    ("Firmware", "common-loading-firmware-onto-chibios-only-boards"),
    ("Firmware", "common-bootloader-update"),
    ("Firmware", "common-install-sdcard"),
    ("Firmware", "common-parameter-reset"),
    ("Indicators", "common-leds-pixhawk"),
    ("Indicators", "common-sounds-pixhawkpx4"),
]
BEGIN, END = "# ---- pages (snapshot.py) ----", "# ---- end pages ----"


def main(clone: str) -> int:
    repo = Path(clone).expanduser().resolve()
    commit = subprocess.run(["git", "-C", str(repo), "rev-parse", "HEAD"], capture_output=True, text=True,
                            check=True).stdout.strip()
    date = subprocess.run(["git", "-C", str(repo), "log", "-1", "--format=%cs"], capture_output=True, text=True,
                          check=True).stdout.strip()
    published = rst.site_pages(repo, SITE)
    out = HERE / "wiki"
    if out.exists():
        shutil.rmtree(out)
    (out / "docs").mkdir(parents=True)
    shutil.copyfile(repo / "LICENSE", out / "LICENSE")
    labels = {}
    for p in published.values():
        labels.update(rst.labels_in(rst.for_site(p.read_text(encoding="utf-8"), SITE)))
    (out / "labels.json").write_text(json.dumps(
        {"source": f"{REPO_URL} at {commit}", "license": "CC BY-SA 3.0 Unported",
         "attribution": "ArduPilot Dev Team", "site": SITE, "labels": dict(sorted(labels.items()))},
        indent=1, ensure_ascii=False) + "\n")
    rows = []
    for topic, page in PAGES:
        src = published.get(page)
        if src is None:
            raise SystemExit(f"{page}: not published on the {SITE} site (not a {SITE} page, and the {SITE} build "
                             f"does not copy it from common/)")
        rel = src.relative_to(repo).as_posix()
        data = src.read_bytes()
        (out / "docs" / src.name).write_bytes(data)
        blocks, _ = rst.parse(rst.for_site(data.decode("utf-8"), SITE), labels)
        title = next((b.text for b in blocks if b.kind == "heading"), page)
        rows.append({"page": page, "topic": topic, "rel": rel, "title": title, "bytes": len(data),
                     "sha256": hashlib.sha256(data).hexdigest()})
    lines = [BEGIN]
    for r in rows:
        t = r["title"].replace('"', '\\"')
        lines += [f"  - id: {r['page']}",
                  f"    title: \"{t} (ArduPilot wiki, Rover; source {r['rel']})\"",
                  f"    topic: \"{r['topic']}\"",
                  f"    url: https://ardupilot.org/{SITE}/docs/{r['page']}.html",
                  f"    edition: \"ardupilot_wiki commit {commit} ({date})\"",
                  "    <<: *wiki",
                  f"    fetch: {{kind: file, path: wiki/docs/{Path(r['rel']).name}, "
                  f"url: \"{REPO_URL}/blob/{commit}/{r['rel']}\"}}"]
    lines.append(END)
    cy = HERE / "corpus.yaml"
    text = cy.read_text()
    text = re.sub(re.escape(BEGIN) + r".*?" + re.escape(END), "\n".join(lines), text, flags=re.S)
    cy.write_text(text)
    print(json.dumps({"commit": commit, "date": date, "pages": len(rows), "bytes": sum(r["bytes"] for r in rows),
                      "labels": len(labels)}, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "~/.cache/harvest/raw/ardupilot_wiki"))
