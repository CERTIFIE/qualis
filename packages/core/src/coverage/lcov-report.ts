import { CoverageLines } from "./coverage-lines.js";
import type { FileLines } from "./line-coverage.js";
import type { ParsedCoverage } from "./parsed-coverage.js";

/** An LCOV tracefile: records `SF` (file), `DA` (line, hits), `BRDA` (line, block, branch, taken), `end_of_record`. */
export class LcovReport {
  private readonly files = new Map<string, FileLines>();
  private current: FileLines | null = null;
  private readonly branches = new Map<number, { total: number; covered: number }>();

  private constructor() {}

  static parse(content: string): ParsedCoverage {
    const report = new LcovReport();

    for (const raw of content.split(/\r?\n/)) {
      report.read(raw.trim());
    }

    report.flush();

    return { sources: [], files: report.files };
  }

  private read(line: string): void {
    if (line.startsWith("SF:")) {
      this.flush();
      this.current = CoverageLines.of(this.files, line.slice(3));
    } else if (line.startsWith("DA:") && this.current) {
      const [ln, hits] = line.slice(3).split(",");
      const n = Number(ln);

      if (n > 0) {
        CoverageLines.merge(this.current, n, { hits: Number(hits) || 0, conditions: 0, coveredConditions: 0 });
      }
    } else if (line.startsWith("BRDA:") && this.current) {
      this.branch(line.slice(5).split(","));
    } else if (line === "end_of_record") {
      this.flush();
      this.current = null;
    }
  }

  /** A branch of a `BRDA` record: covered when taken (`-` is a branch never reached). */
  private branch([ln, , , taken]: string[]): void {
    const n = Number(ln) || 0;

    if (n <= 0) {
      return;
    }

    const b = this.branches.get(n) ?? { total: 0, covered: 0 };

    b.total++;

    if (taken !== "-" && Number(taken) > 0) {
      b.covered++;
    }

    this.branches.set(n, b);
  }

  /** Writes the branches of the current file to its lines. */
  private flush(): void {
    if (this.current) {
      for (const [line, b] of this.branches) {
        CoverageLines.branches(this.current, line, b.total, b.covered, true);
      }
    }

    this.branches.clear();
  }
}
