import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { SolutionIndex } from "@qualis/schema";
import type { DiscoveredProject } from "./discovered-project";

/**
 * The `.qualis/solution.json` a solution analysis writes in its root folder (`qualis analyze` on a folder with several
 * projects). It names the solution and lists its members.
 */
export class SolutionAnalysis {
  /**
   * The solution index of a folder whose latest analysis is a solution analysis: its `solution.json` is newer than its
   * own `report.json`, or it has no report. A folder analysed first as one project and then as a solution keeps the
   * old report.json, which must not hide the solution. Null otherwise.
   */
  static async latest(folder: string): Promise<SolutionIndex | null> {
    const dir = path.join(/*turbopackIgnore: true*/ folder, ".qualis");
    const [index, solution, report] = await Promise.all([
      SolutionAnalysis.read(path.join(dir, "solution.json")),
      stat(path.join(dir, "solution.json")).catch(() => null),
      stat(path.join(dir, "report.json")).catch(() => null),
    ]);

    if (!index || !solution) {
      return null;
    }

    return report && report.mtimeMs > solution.mtimeMs ? null : index;
  }

  /** The discovered projects that a solution index lists. */
  static members(found: readonly DiscoveredProject[], index: SolutionIndex): DiscoveredProject[] {
    const paths = new Set(index.members.map((m) => m.path));

    return found.filter((d) => d.rel !== "" && paths.has(d.rel));
  }

  private static async read(file: string): Promise<SolutionIndex | null> {
    try {
      const data = JSON.parse(await readFile(file, "utf8")) as Partial<Record<keyof SolutionIndex, unknown>>;

      if (typeof data.name !== "string" || !Array.isArray(data.members)) {
        return null;
      }

      return {
        schemaVersion: typeof data.schemaVersion === "string" ? data.schemaVersion : "1.0.0",
        name: data.name,
        members: data.members.filter(SolutionAnalysis.isMember),
      };
    } catch {
      return null;
    }
  }

  private static isMember(this: void, member: unknown): member is SolutionIndex["members"][number] {
    return typeof member === "object" && member !== null && "path" in member && typeof member.path === "string";
  }
}
