import { readFile } from "node:fs/promises";
import path from "node:path";
import { PosixPaths } from "../posix-paths.js";
import { CoverageFormat } from "./coverage-format.js";
import type { CoverageImportResult } from "./coverage-import-result.js";
import { CoverageLines } from "./coverage-lines.js";
import { GoModules } from "./go-modules.js";
import type { CoverageData } from "./line-coverage.js";
import { ReportPaths } from "./report-paths.js";

/** Reads coverage reports (LCOV, Cobertura, OpenCover, JaCoCo, Clover XML or Go profiles, detected from content). */
export class CoverageImport {
  private readonly data: CoverageData = new Map();
  private readonly warnings: string[] = [];
  private readonly paths: ReportPaths;
  private readonly goModules: GoModules;

  private constructor(
    private readonly baseDir: string,
    projectFiles: ReadonlySet<string>,
  ) {
    this.paths = new ReportPaths(baseDir, projectFiles);
    this.goModules = new GoModules(baseDir, projectFiles);
  }

  /** The coverage of the project files the reports name; the files they name but the project lacks are counted. */
  static async run(
    reports: readonly string[],
    baseDir: string,
    projectFiles: ReadonlySet<string>,
  ): Promise<CoverageImportResult> {
    const importer = new CoverageImport(baseDir, projectFiles);

    for (const report of reports) {
      await importer.read(report);
    }

    return { data: importer.data, warnings: importer.warnings };
  }

  private async read(report: string): Promise<void> {
    let content: string;

    try {
      content = await readFile(report, "utf8");
    } catch (error) {
      this.warnings.push(`Cannot read coverage report ${report}: ${(error as Error).message}`);

      return;
    }

    const format = CoverageFormat.detect(content);
    let parsed;

    try {
      parsed = CoverageFormat.parse(format, content);
    } catch (error) {
      this.warnings.push(`Cannot parse coverage report ${report}: ${(error as Error).message}`);

      return;
    }

    const reportDir = path.dirname(report);
    const roots = [...parsed.sources.map((s) => path.resolve(reportDir, s)), reportDir];
    let unmatched = 0;

    for (const [reported, lines] of parsed.files) {
      const file = this.projectFile(reported, roots, format === "go");

      if (!file) {
        unmatched++;
        continue;
      }

      const target = CoverageLines.of(this.data, file);

      for (const [line, value] of lines) {
        CoverageLines.merge(target, line, value);
      }
    }

    if (unmatched > 0) {
      const name = PosixPaths.toPosix(path.relative(this.baseDir, report));

      this.warnings.push(`${unmatched} file(s) of coverage report ${name} do not match analysed files`);
    }
  }

  /** The project file of a reported path: a Go import path through go.mod, any path through ReportPaths. */
  private projectFile(reported: string, roots: readonly string[], go: boolean): string | null {
    if (!go) {
      return this.paths.resolve(reported, roots);
    }

    // `_/absolute/path/file.go`: a local package outside GOPATH.
    const local = /^_(\/|[a-zA-Z]:[\\/])/.test(reported) ? reported.slice(1) : reported;

    return this.goModules.resolve(reported) ?? this.paths.resolve(local, roots);
  }
}
