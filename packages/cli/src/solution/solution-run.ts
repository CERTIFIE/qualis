import path from "node:path";
import {
  ConfigResolver,
  SolutionIndexFile,
  UncoveredFiles,
  type ResolvedConfig,
  type SolutionMember,
} from "@qualis/core";
import { AnalysisRun } from "../analysis-run.js";
import { IssueLines } from "../report/issue-lines.js";
import { Notices } from "../report/notices.js";
import { ProgressLine } from "../terminal/progress-line.js";
import { SafeText } from "../terminal/safe-text.js";
import { ShownPath } from "../terminal/shown-path.js";
import { Style } from "../terminal/style.js";
import type { MemberResult } from "./member-result.js";
import type { SolutionRunOptions } from "./solution-run-options.js";
import { SolutionSummary } from "./solution-summary.js";

/**
 * Analyses each member of a solution as a normal project (its own report and history, the root's configuration
 * overridden by its own), writes `<output>/solution.json` in the root and prints the solution summary.
 */
export class SolutionRun {
  private readonly analysis: AnalysisRun;

  constructor(private readonly options: SolutionRunOptions) {
    this.analysis = new AnalysisRun(options);
  }

  /** Returns the exit code: 2 when a member could not be analysed, 1 when a member's quality gate failed. */
  async run(): Promise<number> {
    const { plan, noFail } = this.options;
    const results: MemberResult[] = [];

    this.progress(this.title());

    for (const [i, member] of plan.members.entries()) {
      const position = Style.bold(`[${i + 1}/${plan.members.length}] ${SafeText.line(member.path)}`);

      this.progress(`${position} ${Style.dim(SafeText.line(member.name))}\n`);
      results.push(await this.member(member));
    }

    const config = this.rootConfig();
    const index = await this.writeIndex(results, config);
    const uncovered = await UncoveredFiles.sensitiveData(
      config,
      plan.members.map((m) => m.path),
    );

    process.stderr.write(Notices.uncovered(uncovered));

    if (!this.options.quiet) {
      process.stdout.write(SolutionSummary.text(plan.name, results));
      process.stdout.write(Style.dim(`Solution: ${ShownPath.of(index)}\n\n`));
    }

    return SolutionSummary.exitCode(results, noFail);
  }

  private rootConfig(): ResolvedConfig {
    const { parent } = this.options;

    return ConfigResolver.load(parent.dir, parent.file ?? undefined, { parent: null });
  }

  private title(): string {
    const { plan, parent } = this.options;
    const from = plan.source === "command line" ? "the command line" : ShownPath.of(parent.file ?? parent.dir);
    const name = SafeText.line(plan.name);

    return Style.dim(`Solution "${name}": ${plan.members.length} projects (from ${SafeText.line(from)})\n`);
  }

  private progress(line: string): void {
    if (!this.options.quiet) {
      process.stderr.write(line);
    }
  }

  /** Analyses a member; an error is printed and kept, so that the other members are analysed. */
  private async member({ path: folder, name, absolutePath }: SolutionMember): Promise<MemberResult> {
    const { quiet, issues, parent } = this.options;

    try {
      const { report, written } = await this.analysis.run({ baseDir: absolutePath, parent, member: folder });

      if (!quiet && issues && report.issues.length > 0) {
        process.stdout.write(`${IssueLines.text(report.issues, folder)}\n`);
      }

      return { path: folder, name: report.project.name, report, written: written.map((w) => ShownPath.of(w)) };
    } catch (error) {
      const { message } = error as Error;

      new ProgressLine(quiet).clear();
      process.stderr.write(Notices.error(`${folder}: ${message}`));

      return { path: folder, name, report: null, written: [], error: message };
    }
  }

  /** Writes `<output>/solution.json` in the root; returns its path. */
  private async writeIndex(results: readonly MemberResult[], config: ResolvedConfig): Promise<string> {
    const { plan, parent, output, analyzeOptions } = this.options;
    const folder = path.resolve(parent.dir, output ?? config.output.dir);

    return await SolutionIndexFile.write(
      parent.dir,
      path.relative(parent.dir, folder) || ".",
      { name: plan.name, members: results.map((r) => SolutionRun.indexed(r, parent.dir)) },
      { confine: output === undefined && !analyzeOptions.trustProject },
    );
  }

  /** A member in the index, with its JSON report when it has one. */
  private static indexed({ path: folder, name, report, written }: MemberResult, root: string) {
    const json = written.find((w) => w.endsWith(".json"));

    return {
      path: folder,
      key: report?.project.key ?? path.posix.basename(folder),
      name: report?.project.name ?? name,
      ...(json !== undefined && { report: path.relative(root, path.resolve(json)).split(path.sep).join("/") }),
      ...(report?.project.tags && { tags: report.project.tags }),
    };
  }
}
