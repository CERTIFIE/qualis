// XML parser configured for the coverage reports.
import { XMLParser } from "fast-xml-parser";

const xml = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "",
  isArray: (name) =>
    [
      "package",
      "class",
      "line",
      "source",
      "testsuite",
      "testcase",
      "UnitTestResult",
      "Module",
      "File",
      "Class",
      "Method",
      "SequencePoint",
      "BranchPoint",
      "group",
      "sourcefile",
      "file",
    ].includes(name),
});

export function parseXml(content: string): Record<string, unknown> {
  return xml.parse(content) as Record<string, unknown>;
}
