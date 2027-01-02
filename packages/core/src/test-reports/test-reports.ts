import { readFile } from "node:fs/promises";
import path from "node:path";
import type { TestSuite } from "@qualis/schema";
import { PosixPaths } from "../posix-paths.js";
import { JunitReport } from "./junit-report.js";
import { TrxReport } from "./trx-report.js";

/** Reads test reports, JUnit XML or TRX (recognised by its `<TestRun>`). */
export class TestReports {
  /** The suites of the reports; a report that cannot be read is a warning. */
  static async read(reports: readonly string[], baseDir: string): Promise<{ suites: TestSuite[]; warnings: string[] }> {
    const suites: TestSuite[] = [];
    const warnings: string[] = [];

    for (const report of reports) {
      const rel = PosixPaths.toPosix(path.relative(baseDir, report));

      try {
        const content = await readFile(report, "utf8");

        suites.push(
          ...(/<TestRun[\s>]/.test(content) ? TrxReport.parse(content, rel) : JunitReport.parse(content, rel, baseDir)),
        );
      } catch (error) {
        warnings.push(`Cannot import test report ${rel}: ${(error as Error).message}`);
      }
    }

    return { suites, warnings };
  }
}
