import type { Ecosystem } from "../locked-package.js";
import type { AdvisorySeverity } from "./advisory.js";

/** A package as the sources look it up: its ecosystem, name and version. */
export type PackageId = { ecosystem: Ecosystem; name: string; version: string };

/** How the sources identify packages and read the values they share. */
export class PackageKeys {
  /** The key of a package version; NuGet names do not depend on case. */
  static key(p: PackageId): string {
    return `${p.ecosystem}:${p.ecosystem === "NuGet" ? p.name.toLowerCase() : p.name}@${p.version}`;
  }

  static sameName(ecosystem: Ecosystem, a: string, b: string): boolean {
    return ecosystem === "NuGet" ? a.toLowerCase() === b.toLowerCase() : a === b;
  }

  /** A severity as the databases write it (`HIGH`, `moderate`); undefined for anything else. */
  static severity(text: unknown): AdvisorySeverity | undefined {
    const s = typeof text === "string" ? text.toLowerCase() : "";

    if (s === "critical" || s === "high" || s === "low") {
      return s;
    }

    return s === "medium" || s === "moderate" ? "medium" : undefined;
  }

  /** The CVSS version of a 3.x vector (`CVSS:3.1/…`). */
  static cvss3Version(vector: string): string {
    return /^CVSS:(3\.\d)/.exec(vector)?.[1] ?? "3.x";
  }
}
