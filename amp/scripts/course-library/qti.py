"""Package the same unit assessments as constructed-response QTI 2.1 items."""
import json
from pathlib import Path
import sys
from xml.etree import ElementTree as ET
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

QTI = "http://www.imsglobal.org/xsd/imsqti_v2p1"
CP = "http://www.imsglobal.org/xsd/imscp_v1p1"


def write(archive, name, root):
    info = ZipInfo(name)
    archive.writestr(info, ET.tostring(root, encoding="UTF-8", xml_declaration=True),
                     compress_type=ZIP_DEFLATED)


def publish(slug, course, output):
    manifest = ET.Element("manifest", xmlns=CP, identifier=f"amp_{slug}")
    ET.SubElement(manifest, "organizations")
    resources = ET.SubElement(manifest, "resources")
    units = [u for s in course["semesters"] for u in s["units"]]
    with ZipFile(output, "w") as archive:
        for n, unit in enumerate(units, 1):
            uid = f"{slug}_{n}"
            title = f'{course["title"]} · {n}. {unit["title"]}'
            test = ET.Element("assessmentTest", xmlns=QTI, identifier=uid, title=title)
            part = ET.SubElement(test, "testPart", identifier="unit",
                                 navigationMode="nonlinear", submissionMode="simultaneous")
            section = ET.SubElement(part, "assessmentSection", identifier="questions",
                                    title=unit["title"], visible="true")
            resource = ET.SubElement(resources, "resource", identifier=uid,
                                     type="imsqti_test_xmlv2p1", href=uid + ".xml")
            ET.SubElement(resource, "file", href=uid + ".xml")
            for k, (question, _, _) in enumerate(unit["assessment"], 1):
                iid = f"{uid}_{k}"
                file = iid + ".xml"
                item = ET.Element("assessmentItem", xmlns=QTI, identifier=iid,
                                  title=f'{course["title"]} · {n}.{k}',
                                  adaptive="false", timeDependent="false")
                ET.SubElement(item, "responseDeclaration", identifier="RESPONSE",
                              cardinality="single", baseType="string")
                ET.SubElement(item, "outcomeDeclaration", identifier="SCORE",
                              cardinality="single", baseType="float",
                              externalScored="human", normalMaximum="2", normalMinimum="0")
                body = ET.SubElement(item, "itemBody")
                ET.SubElement(body, "p").text = question
                response = ET.SubElement(body, "extendedTextInteraction",
                                         responseIdentifier="RESPONSE", expectedLines="6")
                ET.SubElement(response, "prompt").text = (
                    "Show how you reached your answer. Include units and justify assumptions."
                )
                write(archive, file, item)
                ET.SubElement(section, "assessmentItemRef", identifier=iid, href=file)
                ET.SubElement(resource, "dependency", identifierref=iid)
                item_resource = ET.SubElement(resources, "resource", identifier=iid,
                                               type="imsqti_item_xmlv2p1", href=file)
                ET.SubElement(item_resource, "file", href=file)
            write(archive, uid + ".xml", test)
        write(archive, "imsmanifest.xml", manifest)

    # An independent read of the linked resources must recover the print prompts in order.
    with ZipFile(output) as archive:
        inventory = ET.fromstring(archive.read("imsmanifest.xml"))
        files = {r.attrib["identifier"]: r.attrib["href"]
                 for r in inventory.iter(f"{{{CP}}}resource")}
        for n, unit in enumerate(units, 1):
            test = ET.fromstring(archive.read(files[f"{slug}_{n}"]))
            prompts = []
            for ref in test.iter(f"{{{QTI}}}assessmentItemRef"):
                path = files[ref.attrib["identifier"]]
                if path != ref.attrib["href"]:
                    raise ValueError(path)
                item = ET.fromstring(archive.read(path))
                prompts.append(item.findtext(f".//{{{QTI}}}p"))
            if prompts != [row[0] for row in unit["assessment"]]:
                raise ValueError(unit["title"])


if __name__ == "__main__":
    source = Path(sys.argv[1])
    publish(source.stem, json.loads(source.read_text(encoding="utf-8")), Path(sys.argv[2]))
