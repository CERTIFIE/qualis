import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { analyze, findConfigFile, isSolutionConfig, loadConfig, readConfigFile, readSolutionIndex, solutionIndexPath, validate, writeReport, writeSolutionIndex, type AnalyzeOptions, type LayoutPlan, type ParentConfig } from "@qualis/core";
import type { QualisConfig, Report, SolutionIndex } from "@qualis/schema";
import { bold, dim, errorLine, quietNotices, securityWarnings } from "./format.js";
import { memberIssueLines, solutionSummary } from "./solution-summary.js";
import type { MemberResult } from "./solution-summary.js";

export { solutionSummary } from "./solution-summary.js";
export { terminalPrompt, canAsk, describeProjects, undecidedMessage, askLayout, applyChoice, saveChoice, decideLayout } from "./solution-layout.js";
export type { Prompt, LayoutChoice, LayoutDecision } from "./solution-layout.js";

export interface SolutionRunOptions {
  plan: Extract<LayoutPlan, { kind: "solution" }>;
  parent: ParentConfig;
  /** Passed to `analyze` for each member (the solution root's options). */
  analyzeOptions: Omit<AnalyzeOptions, "baseDir" | "configFile" | "parentConfig">;
  format?: string;
  output?: string;
  history?: string;
  issues: boolean;
  quiet: boolean;
  noFail: boolean;
}

/**
 * Analyses each member as a normal project (its own report and history, the root's configuration overridden by its
 * own), writes `<output>/solution.json` in the root and prints the solution summary. Exit code: 2 when a member
 * could not be analysed, 1 when a member's quality gate failed, 0 otherwise.
 */
export async function runSolution(options: SolutionRunOptions): Promise<number> {
  const { plan, parent } = options;
  const results: MemberResult[] = [];
  const rel = (f: string) => path.relative(process.cwd(), f) || f;

  if (!options.quiet) {
    const from = plan.source === "command line" ? "the command line" : rel(parent.file ?? parent.dir);

    process.stderr.write(dim(`Solution "${plan.name}": ${plan.members.length} projects (from ${from})\n`));
  }

  for (const [i, member] of plan.members.entries()) {
    if (!options.quiet) {
      process.stderr.write(`${bold(`[${i + 1}/${plan.members.length}] ${member.path}`)} ${dim(member.name)}\n`);
    }

    try {
      const report = await analyze({ ...options.analyzeOptions, baseDir: member.absolutePath, parentConfig: parent });

      if (!options.quiet && process.stderr.isTTY) {
        process.stderr.write("\r\x1b[K");
      }

      process.stderr.write(securityWarnings(report, member.path));

      if (options.quiet) {
        process.stderr.write(quietNotices(report, member.path));
      }

      const config = loadConfig(member.absolutePath, undefined, { parent });
      const formats = (options.format?.split(",").map((f) => f.trim()) ?? config.output.formats) as ("json" | "sarif")[];

      for (const f of formats) {
        if (f !== "json" && f !== "sarif") {
          throw new Error(`Unknown format "${String(f)}"`);
        }
      }

      const outputDir = path.resolve(member.absolutePath, options.output ?? config.output.dir);
      const history = options.history === undefined ? config.output.history : Number(options.history);

      if (!Number.isInteger(history) || history < 0) {
        throw new Error("--history must be a non-negative integer");
      }

      const written = await writeReport(report, outputDir, formats, history, {
        ...(options.output === undefined && !options.analyzeOptions.trustProject && { confineTo: member.absolutePath }),
      });

      if (!options.quiet && options.issues && report.issues.length) {
        process.stdout.write(memberIssueLines(member.path, report) + "\n");
      }

      results.push({ path: member.path, name: report.project.name, report, written: written.map(rel) });
    } catch (error) {
      if (!options.quiet && process.stderr.isTTY) {
        process.stderr.write("\r\x1b[K");
      }

      const message = (error as Error).message;

      process.stderr.write(errorLine(`${member.path}: ${message}`));
      results.push({ path: member.path, name: member.name, report: null, written: [], error: message });
    }
  }

  const rootConfig = loadConfig(parent.dir, parent.file ?? undefined, { parent: null });
  const rootOutput = path.resolve(parent.dir, options.output ?? rootConfig.output.dir);
  const index = await writeSolutionIndex(parent.dir, path.relative(parent.dir, rootOutput) || ".", {
    name: plan.name,
    members: results.map((r) => {
      const json = r.report ? r.written.map((w) => path.resolve(process.cwd(), w)).find((w) => w.endsWith(".json")) : undefined;

      return {
        path: r.path,
        key: r.report?.project.key ?? path.posix.basename(r.path),
        name: r.report?.project.name ?? r.name,
        ...(json && { report: path.relative(parent.dir, json).split(path.sep).join("/") }),
      };
    }),
  }, { confine: options.output === undefined && !options.analyzeOptions.trustProject });

  if (!options.quiet) {
    process.stdout.write(solutionSummary(plan.name, results));
    process.stdout.write(dim(`Solution: ${rel(index)}\n\n`));
  }

  if (results.some((r) => r.report === null)) {
    return 2;
  }

  return results.some((r) => r.report!.qualityGate.status === "failed") && !options.noFail ? 1 : 0;
}

// ------------------------------------------------------------------ reading a solution's reports (validate, result)

export interface FoundSolution {
  /** The solution's root folder. */
  dir: string;
  /** Its `solution.json`. */
  file: string;
  index: SolutionIndex;
  /** Each member's latest report (absolute), as the index lists it or in the member's `.qualis/`. */
  members: Array<{ path: string; name: string; report: string }>;
}

/**
 * The solution a folder is the root of, for `validate` and `result`: its `<output>/solution.json`, when the folder
 * is configured as a solution, or when it has no report of its own. Null for a file, or a folder that is a project.
 */
export function findSolution(target: string, configFile?: string): FoundSolution | null {
  const dir = path.resolve(target);

  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    return null;
  }

  const configPath = configFile ? path.resolve(configFile) : findConfigFile(dir);
  const config: QualisConfig = configPath && existsSync(configPath) ? readConfigFile(configPath) : {};
  const outputDir = config.output?.dir ?? ".qualis";
  const index = readSolutionIndex(dir, outputDir);

  if (!index) {
    return null;
  }

  const ownReport = [path.join(dir, "report.json"), path.join(path.resolve(dir, outputDir), "report.json")].some((f) => existsSync(f));

  if (ownReport && !isSolutionConfig(config)) {
    return null;
  }

  return {
    dir,
    file: solutionIndexPath(dir, outputDir),
    index,
    members: index.members.map((m) => ({ path: m.path, name: m.name, report: path.resolve(dir, m.report ?? `${m.path}/.qualis/report.json`) })),
  };
}

const shownPath = (f: string) => path.relative(process.cwd(), f) || f;

function readMemberReport(file: string): { report: Report | null; error?: string } {
  if (!existsSync(file)) {
    return { report: null, error: "no report: analyse it" };
  }

  try {
    return { report: JSON.parse(readFileSync(file, "utf8")) as Report };
  } catch (error) {
    return { report: null, error: (error as Error).message };
  }
}

/** `qualis validate` on a solution root: its solution.json and every member's report. Exit 0 when all are valid, else 2. */
export function validateSolution(solution: FoundSolution): number {
  let ok = true;
  const own = validate("solution", solution.index);

  if (own.valid) {
    process.stdout.write(`${shownPath(solution.file)}: valid solution index "${solution.index.name}" (${solution.members.length} projects)\n`);
  } else {
    ok = false;
    process.stderr.write(`${shownPath(solution.file)}: invalid solution index\n  ${own.errors.join("\n  ")}\n`);
  }

  for (const m of solution.members) {
    const { report, error } = readMemberReport(m.report);

    if (!report) {
      ok = false;
      process.stderr.write(`${shownPath(m.report)}: ${error}\n`);
      continue;
    }

    const result = validate("report", report);

    if (result.valid) {
      process.stdout.write(`${shownPath(m.report)}: valid Qualis report (schema ${report.schemaVersion})\n`);
    } else {
      ok = false;
      process.stderr.write(`${shownPath(m.report)}: invalid report\n  ${result.errors.join("\n  ")}\n`);
    }
  }

  return ok ? 0 : 2;
}

/**
 * `qualis result` on a solution root: the solution summary from each member's latest report. Exit 2 when a member
 * has no readable report, else 1 when a member's quality gate failed (unless `noFail`), else 0.
 */
export function solutionResult(solution: FoundSolution, options: { issues: boolean; json: boolean; noFail: boolean }): number {
  const results: MemberResult[] = solution.members.map((m) => {
    const { report, error } = readMemberReport(m.report);
    const valid = report && typeof report === "object" && report.qualityGate && report.measures ? report : null;

    return { path: m.path, name: m.name, report: valid, written: [shownPath(m.report)], ...(!valid && { error: error ?? "not a Qualis report" }) };
  });
  const missing = results.some((r) => r.report === null);
  const failed = results.some((r) => r.report?.qualityGate.status === "failed");
  const exit = missing ? 2 : failed && !options.noFail ? 1 : 0;

  if (options.json) {
    const members = results.map((r) =>
      r.report
        ? { path: r.path, report: r.written[0], project: r.report.project, analysis: r.report.analysis, qualityGate: r.report.qualityGate, measures: r.report.measures }
        : { path: r.path, report: r.written[0], error: r.error },
    );

    process.stdout.write(JSON.stringify({ solution: { name: solution.index.name, index: shownPath(solution.file) }, members }, null, 2) + "\n");

    return exit;
  }

  if (options.issues) {
    for (const r of results) {
      if (r.report?.issues.length) {
        process.stdout.write(memberIssueLines(r.path, r.report) + "\n");
      }
    }
  }

  process.stdout.write(solutionSummary(solution.index.name, results));

  return exit;
}
