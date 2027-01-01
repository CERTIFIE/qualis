import path from "node:path";
import { ConfigResolver } from "@qualis/core";
import type { AnalysisRunOptions } from "../analysis-run-options.js";
import { AnalysisRun } from "../analysis-run.js";
import { CiEnvironment } from "../ci-environment.js";
import { CliManifest } from "../cli-manifest.js";
import { ExitCodes } from "../exit-codes.js";
import { OutputOptions } from "../output-options.js";
import { IssueLines } from "../report/issue-lines.js";
import { ReportSummary } from "../report/report-summary.js";
import { LayoutDecider, type LayoutDecision } from "../solution/layout-decider.js";
import { LayoutFlags } from "../solution/layout-flags.js";
import { SolutionRun } from "../solution/solution-run.js";
import { TerminalLogger } from "../terminal/terminal-logger.js";
import { TerminalPrompt } from "../terminal/terminal-prompt.js";
import { TrustStore } from "../trust-store.js";
import type { TrustRequest } from "../trust-request.js";
import { Trust } from "../trust.js";
import { AnalyzeFlags, type AnalyzeValues } from "./analyze-flags.js";
import { AnalyzeOverrides } from "./analyze-overrides.js";

type Overrides = ReturnType<typeof AnalyzeOverrides.of>;
type Layout = Exclude<LayoutDecision, { kind: "exit" }>;

/** `qualis analyze [dir]`: analyses a project, or each project of a solution, and evaluates the quality gate. */
export class AnalyzeCommand {
  private constructor(
    private readonly baseDir: string,
    private readonly values: AnalyzeValues,
    private readonly overrides: Overrides,
  ) {}

  /** Runs the command; returns the exit code. */
  static async run(args: string[]): Promise<number> {
    const { values, positionals } = AnalyzeFlags.parse(args);
    const baseDir = path.resolve(positionals[0] ?? ".");

    return await new AnalyzeCommand(baseDir, values, AnalyzeOverrides.of(values)).analyze();
  }

  private async analyze(): Promise<number> {
    const { baseDir, values } = this;
    // One folder, several projects: one report for the folder, or one per project (docs/content/several-projects.md).
    const layout = await LayoutDecider.decide(baseDir, {
      ...(values.config && { configFile: values.config }),
      ...(values.as !== undefined && { as: values.as }),
      projects: LayoutFlags.projects(values.projects),
      interactive: TerminalPrompt.canAsk(),
    });

    if (layout.kind === "exit") {
      return layout.code;
    }

    const trustProject = await this.trust(layout);

    // Before the analysis, which may run tests for minutes: a wrong option fails now, once for a whole solution.
    OutputOptions.check(values.format, values.history);
    const options = this.runOptions(trustProject);

    if (layout.kind === "project") {
      return await this.project(options);
    }

    const { plan, parent } = layout;
    const noFail = Boolean(values["no-fail"]);

    return await new SolutionRun({ ...options, plan, parent, issues: Boolean(values.issues), noFail }).run();
  }

  /** The project's own code (tests.run, plugins it provides) runs only when the project is trusted. */
  private async trust(layout: Layout): Promise<boolean> {
    const flag = Boolean(this.values.trust);
    const interactive = TerminalPrompt.canAsk();

    return await Trust.decide(flag || !interactive ? [] : this.trustRequests(layout), {
      flag,
      interactive,
      memory: { folder: this.baseDir, store: new TrustStore() },
    });
  }

  private trustRequests(layout: Layout): TrustRequest[] {
    const options = {
      resolveFrom: [CliManifest.DIR],
      commandsOverridden: this.overrides.testCommands !== undefined,
    };

    if (layout.kind === "project") {
      const request = Trust.request("", ConfigResolver.load(this.baseDir, this.values.config), options);

      return request ? [request] : [];
    }

    const { plan, parent } = layout;

    return plan.members.flatMap(
      (m) => Trust.request(m.path, ConfigResolver.load(m.absolutePath, undefined, { parent }), options) ?? [],
    );
  }

  private runOptions(trustProject: boolean): AnalysisRunOptions {
    const { values, overrides } = this;
    const quiet = Boolean(values.quiet);

    return {
      analyzeOptions: {
        overrides,
        resolvePluginsFrom: [CliManifest.DIR],
        trustProject,
        strictPlugins: Boolean(values["strict-plugins"]),
        log: new TerminalLogger(Boolean(values.verbose)),
        // The test commands' output goes to stderr, so that stdout keeps only the summary.
        ...(!quiet && { onCommandOutput: (chunk: string) => void process.stderr.write(chunk) }),
      },
      format: values.format,
      output: values.output,
      history: values.history,
      quiet,
      reuse: !CiEnvironment.detected(),
      force: Boolean(values.force),
    };
  }

  private async project(options: AnalysisRunOptions): Promise<number> {
    const { baseDir, values } = this;
    const { report, written } = await new AnalysisRun(options).run({ baseDir, configFile: values.config });

    if (!options.quiet) {
      if (values.issues && report.issues.length > 0) {
        process.stdout.write(`${IssueLines.text(report.issues)}\n`);
      }

      const files = written.map((w) => path.relative(process.cwd(), w));

      process.stdout.write(ReportSummary.text(report, files));
    }

    return ExitCodes.ofGate(report.qualityGate.status, Boolean(values["no-fail"]));
  }
}
