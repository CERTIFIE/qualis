import type { LockedPackage } from "../locked-package.js";
import { Versions } from "../versions.js";
import { LockedPackages } from "./locked-packages.js";
import { MsbuildXml, type XmlItem } from "./msbuild-xml.js";
import { TextLines } from "./text-lines.js";

/** The legacy `packages.config` of .NET Framework projects. */
export class PackagesConfig {
  static parse(text: string, manifest: string): LockedPackage[] {
    const doc = MsbuildXml.parse(text) as { packages?: { package?: XmlItem[] } };
    const out: LockedPackage[] = [];

    for (const item of doc.packages?.package ?? []) {
      const name = MsbuildXml.attr(item, "id");
      const version = MsbuildXml.attr(item, "version");

      if (!name || !version || !Versions.isVersion(version)) {
        continue;
      }

      out.push({
        ecosystem: "NuGet",
        name,
        version,
        manifest,
        line: TextLines.lineOf(text, `"${name}"`),
        direct: true,
        ...(MsbuildXml.attr(item, "developmentDependency") === "true" && { dev: true }),
      });
    }

    return LockedPackages.unique(out);
  }
}
