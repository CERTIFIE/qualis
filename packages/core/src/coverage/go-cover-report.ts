import { CoverageLines } from "./coverage-lines.js";
import type { FileLines } from "./line-coverage.js";
import type { ParsedCoverage } from "./parsed-coverage.js";

/**
 * A Go coverage profile (`go test -coverprofile`). Each block `file.go:l1.c1,l2.c2 statements count` marks its lines
 * with its count; a line is covered when any block on it ran. Blocks without statements are skipped. File names are
 * import paths (`example.com/mod/pkg/file.go`), resolved with the project's go.mod files (GoModules).
 */
export class GoCoverReport {
  private static readonly BLOCK = /^(.+):(\d+)\.\d+,(\d+)\.\d+ (\d+) (\d+)$/;

  static parse(content: string): ParsedCoverage {
    const files = new Map<string, FileLines>();
    let sawMode = false;

    for (const raw of content.split(/\r?\n/)) {
      const line = raw.trim();

      if (line.startsWith("mode:")) {
        sawMode = true;
      } else if (line) {
        GoCoverReport.block(files, line);
      }
    }

    if (!sawMode) {
      throw new Error("not a Go coverage profile (missing mode: line)");
    }

    return { sources: [], files };
  }

  /** The module path of a go.mod (`module example.com/app`, quoted or not), read line by line. */
  static modulePath(goMod: string): string | undefined {
    const line = goMod
      .split("\n")
      .map((raw) => raw.trim())
      .find((l) => l.startsWith("module") && /^\s/.test(l.slice(6)));

    if (line === undefined) {
      return undefined;
    }

    const rest = line.slice(6).trim();

    if (rest.startsWith('"')) {
      const end = rest.indexOf('"', 1);

      return rest.slice(1, end === -1 ? 1 : end) || undefined;
    }

    const end = rest.search(/[\s"]/);

    return rest.slice(0, end === -1 ? rest.length : end) || undefined;
  }

  private static block(files: Map<string, FileLines>, line: string): void {
    const m = GoCoverReport.BLOCK.exec(line);

    if (!m?.[1] || Number(m[4]) === 0) {
      return;
    }

    const lines = CoverageLines.of(files, m[1]);
    const first = Number(m[2]);
    const last = Math.max(first, Number(m[3]));

    CoverageLines.block(lines, first, last, Number(m[5]) || 0);
  }
}
