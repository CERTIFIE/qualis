import { XMLParser } from "fast-xml-parser";

/** An element of an MSBuild or NuGet XML file, its attributes prefixed with `@`. */
export type XmlItem = Record<string, unknown>;

/** Reads the XML of .NET project files, `Directory.Packages.props` and `packages.config`. */
export class MsbuildXml {
  private static readonly PARSER = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@",
    isArray: (name) => ["ItemGroup", "PackageReference", "PackageVersion", "package"].includes(name),
  });

  static parse(text: string): unknown {
    return MsbuildXml.PARSER.parse(text);
  }

  /** An attribute (or child element) of an item, trimmed; undefined when absent. */
  static attr(item: XmlItem, name: string): string | undefined {
    const v = item[`@${name}`] ?? item[name];

    if (typeof v === "string") {
      return v.trim();
    }

    return typeof v === "number" ? String(v) : undefined;
  }

  /** The items named `element` in the `ItemGroup`s of a project. */
  static items(doc: unknown, element: string): XmlItem[] {
    const project = (doc as { Project?: { ItemGroup?: XmlItem[] } }).Project;

    return (project?.ItemGroup ?? []).flatMap((g) => (g[element] as XmlItem[] | undefined) ?? []);
  }
}
