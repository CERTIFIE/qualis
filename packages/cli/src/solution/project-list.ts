import path from "node:path";
import { ProjectDetector, type ProjectCandidate, type ProjectDetection } from "@qualis/core";
import { SafeText } from "../terminal/safe-text.js";
import { Style } from "../terminal/style.js";

/** The projects detected in a folder, as the question and the messages show them. */
export class ProjectList {
  /** The projects selected by default, with the tests named apart. */
  static text(detection: ProjectDetection): string {
    const width = ProjectList.width(detection);
    const lines = ProjectDetector.defaultMembers(detection).map((c) => `  ${ProjectList.project(c, width)}`);
    const tests = detection.candidates.filter((c) => c.test).map((c) => SafeText.line(c.path));

    if (tests.length > 0) {
      lines.push(Style.dim(`  (tests: ${tests.join(", ")} — not selected)`));
    }

    return lines.join("\n");
  }

  /** Every project with its number, to choose from. */
  static numbered(detection: ProjectDetection): string {
    const width = ProjectList.width(detection);

    return detection.candidates
      .map((c, i) => {
        const tests = c.test ? Style.dim("  (tests)") : "";

        return `  ${String(i + 1).padStart(2)}) ${ProjectList.project(c, width)}${tests}`;
      })
      .join("\n");
  }

  private static width(detection: ProjectDetection): number {
    return Math.max(...detection.candidates.map((c) => SafeText.line(c.path).length));
  }

  private static project(c: ProjectCandidate, width: number): string {
    const marker = ProjectList.marker(c);
    const label =
      c.file && marker === "package.json" ? `${marker.padEnd(18)} ${SafeText.line(c.name)}` : SafeText.line(marker);

    return `${SafeText.line(c.path).padEnd(width)}   ${label}`;
  }

  /** What makes the folder a project: the file that names it, or its strongest marker. */
  private static marker(c: ProjectCandidate): string {
    if (c.file) {
      return path.posix.basename(c.file);
    }

    return c.markers.includes("qualis") ? "qualis" : (c.markers[0] ?? "");
  }
}
