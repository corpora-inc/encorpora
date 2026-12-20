"""Assemble editions from explicit file lists and check local catalog links."""
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import sys
from zipfile import ZIP_DEFLATED, ZipFile


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = set()

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self.paths.add(dict(attrs)["href"])


def bundle(root, student):
    index = "students.html" if student else "index.html"
    parser = Links()
    parser.feed((root / index).read_text(encoding="utf-8"))
    manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
    digests = {entry["id"] + ".pdf": entry["sha256"] for entry in manifest}
    workshops = root / "workshops" / "manifest.json"
    if workshops.exists():
        for workshop in json.loads(workshops.read_text(encoding="utf-8")):
            for edition in ("student", "teacher"):
                entry = workshop[edition]
                digests[entry["path"]] = entry["sha256"]

    output = root / ("student-books.zip" if student else "educator-library.zip")
    with ZipFile(output, "w", compression=ZIP_DEFLATED) as package:
        package.write(root / index, "index.html")
        for path in sorted(parser.paths):
            source = (root / path).resolve()
            if not source.is_relative_to(root) or Path(path).is_absolute() or ".." in Path(path).parts:
                raise ValueError(path)
            if student and not path.endswith(("-student.pdf", "-student.html")):
                raise ValueError(f"Unexpected learner resource {path}")
            if path.endswith(".pdf") and sha256(source.read_bytes()).hexdigest() != digests[path]:
                raise ValueError(f"PDF hash mismatch for {path}")
            package.write(source, path)

    with ZipFile(output) as package:
        if package.testzip() or set(package.namelist()) != parser.paths | {"index.html"}:
            raise ValueError(output)


if __name__ == "__main__":
    for student in (True, False):
        bundle(Path(sys.argv[1]).resolve(), student)
