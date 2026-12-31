import { XMLParser } from "fast-xml-parser";

/**
 * A node of a parsed XML report, read without assuming its shape: a missing child is an empty node, a missing
 * attribute an empty text, so that a report that is not what it claims gives no data instead of a crash.
 */
export class XmlNode {
  /** The elements that may repeat in the reports Qualis reads: always lists, also when there is one. */
  private static readonly LISTS = new Set([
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
  ]);

  private static readonly PARSER = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "",
    // Elements only: an attribute is one value, also when it has the name of a repeatable element (`file`).
    isArray: (name, _path, _leaf, isAttribute) => !isAttribute && XmlNode.LISTS.has(name),
  });

  private constructor(readonly value: unknown) {}

  /** Parses an XML document; attributes and child elements are both children of their element. */
  static parse(content: string): XmlNode {
    const document: unknown = XmlNode.PARSER.parse(content);

    return new XmlNode(document);
  }

  /** Whether the node exists in the document. */
  get exists(): boolean {
    return this.value !== undefined && this.value !== null;
  }

  /** A child element or an attribute. */
  child(name: string): XmlNode {
    const value: unknown =
      typeof this.value === "object" && this.value !== null ? Reflect.get(this.value, name) : undefined;

    return new XmlNode(value);
  }

  /** The children of a name, as a list (one, several or none). */
  children(name: string): XmlNode[] {
    const value = this.child(name).value;

    if (Array.isArray(value)) {
      const items: unknown[] = value;

      return items.map((item) => new XmlNode(item));
    }

    return value === undefined || value === null ? [] : [new XmlNode(value)];
  }

  /** The text of the node, or of a child or attribute; empty when missing. */
  text(name?: string): string {
    const value = name === undefined ? this.value : this.child(name).value;

    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      return String(value);
    }

    return "";
  }

  /** The number of a child or attribute; 0 when missing or not a number. */
  number(name: string): number {
    return Number(this.text(name)) || 0;
  }
}
