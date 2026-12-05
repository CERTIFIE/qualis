import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import {
  analyze,
  CONFIG_FILE_NAMES,
  defaultMembers,
  findConfigFile,
  isSolutionConfig,
  loadConfig,
  planLayout,
  projectPatterns,
  readConfigFile,
  readSolutionIndex,
  solutionIndexPath,
  validate,
  writeReport,
  writeSolutionIndex,
  type AnalyzeOptions,
  type LayoutOverride,
  type LayoutPlan,
  type ParentConfig,
  type ProjectDetection,
} from "@qualis/core";
import type { QualisConfig, Rating, Report, SolutionIndex } from "@qualis/schema";
import { bold, dim, errorLine, green, issueLines, red, quietNotices, securityWarnings, yellow } from "./format.js";

// One folder, several projects (design/cli-parity.md, section 7): the question, the saved answer, and the analysis
// of a solution (one report per project, plus <output>/solution.json in the root).

/** Questions and answers on the terminal; replaceable in tests. */
export interface Prompt {
  ask(question: string): Promise<string>;
  write(text: string): void;
  close(): void;
}

export function terminalPrompt(): Prompt {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: false });
  // The iterator buffers lines typed (or pasted) ahead of the question; `rl.question` would drop them.
  const lines = rl[Symbol.asyncIterator]();

  return {
    async ask(question) {
      process.stdout.write(question);
      const next = await lines.next();

      if (next.done) {
        throw new Error("no answer: the input ended");
      }

      return next.value;
    },
    write: (t) => void process.stdout.write(t),
    close: () => rl.close(),
  };
}

/** A person can answer: stdin and stdout are terminals and this is not CI. */
export const canAsk = () => Boolean(process.stdin.isTTY && process.stdout.isTTY) && !process.env["CI"];

export interface LayoutChoice {
  as: "project" | "solution";
  name?: string;
  /** Member folders or globs. */
  projects?: string[];
}

const markerLabel = (c: ProjectDetection["candidates"][number]) =>
  c.file ? path.posix.basename(c.file) : c.markers.includes("qualis") ? "qualis" : c.markers[0]!;

/** The list of detected projects, as the question and the CI error show it. */
export function describeProjects(detection: ProjectDetection, numbered = false): string {
  const width = Math.max(...detection.candidates.map((c) => c.path.length));
  const lines: string[] = [];
  const shown = numbered ? detection.candidates : defaultMembers(detection);

  shown.forEach((c, i) => {
    const marker = markerLabel(c);
    const label = c.file && marker === "package.json" ? `${marker.padEnd(18)} ${c.name}` : marker;

    lines.push(`  ${numbered ? `${String(i + 1).padStart(2)}) ` : ""}${c.path.padEnd(width)}   ${label}${numbered && c.test ? dim("  (tests)") : ""}`);
  });
  const tests = detection.candidates.filter((c) => c.test);

  if (!numbered && tests.length) {
    lines.push(dim(`  (tests: ${tests.map((t) => t.path).join(", ")} — not selected)`));
  }

  return lines.join("\n");
}

/** The error of `analyze` without a terminal and without a saved choice (7.4). */
export function undecidedMessage(detection: ProjectDetection): string {
  const members = defaultMembers(detection);

  return (
    `error: this folder contains ${members.length} projects (${members.map((m) => m.path).join(", ")}).\n` +
    `Decide how to analyse it, either in qualis.config.json ("layout": "project", or a "solution" section)\n` +
    `or on the command line: qualis analyze --as project | --as solution [--projects <glob,...>]\n` +
    "Run `qualis init` in a terminal to choose interactively.\n"
  );
}

function parseSelection(answer: string, detection: ProjectDetection): string[] | null {
  const all = detection.candidates;
  const picked = new Set<string>();

  for (const part of answer.split(/[,\s]+/).filter(Boolean)) {
    const range = /^(\d+)-(\d+)$/.exec(part);
    const numbers = range ? Array.from({ length: Number(range[2]) - Number(range[1]) + 1 }, (_, i) => Number(range[1]) + i) : /^\d+$/.test(part) ? [Number(part)] : null;

    if (!numbers) {
      return null;
    }

    for (const n of numbers) {
      if (n < 1 || n > all.length) {
        return null;
      }

      picked.add(all[n - 1]!.path);
    }
  }

  return all.map((c) => c.path).filter((p) => picked.has(p));
}

/** Asks the question of design/cli-parity.md 7.3; returns the choice and whether to save it. */
export async function askLayout(detection: ProjectDetection, prompt: Prompt, options: { askSave?: boolean } = {}): Promise<{ choice: LayoutChoice; save: boolean }> {
  const members = defaultMembers(detection);

  prompt.write(`This folder contains ${members.length} projects:\n${describeProjects(detection)}\n\n`);
  prompt.write("How should Qualis analyse it?\n");
  prompt.write("  1) As one project: one report for the whole folder\n");
  prompt.write("  2) As a solution: one report per project, grouped as a solution\n");
  prompt.write("  3) As a solution, choosing the projects\n");
  let option = "";

  while (!["1", "2", "3"].includes(option)) {
    option = (await prompt.ask("Choice [1-3]: ")).trim();
  }

  let choice: LayoutChoice;

  if (option === "1") {
    choice = { as: "project" };
  } else {
    let chosen = members.map((m) => m.path);

    if (option === "3") {
      prompt.write(`\n${describeProjects(detection, true)}\n`);
      const preset = detection.candidates.flatMap((c, i) => (c.test ? [] : [i + 1])).join(",");

      for (;;) {
        const answer = (await prompt.ask(`Projects (numbers, e.g. 1,3-4) [${preset}]: `)).trim();
        const selection = answer ? parseSelection(answer, detection) : chosen;

        if (selection && selection.length > 0) {
          chosen = selection;
          break;
        }

        prompt.write("Type the numbers of the projects, separated by commas.\n");
      }
    }

    const name = (await prompt.ask(`Solution name [${detection.defaultName}]: `)).trim() || detection.defaultName;

    choice = { as: "solution", name, projects: projectPatterns(detection, chosen) };
  }

  let save = false;

  if (options.askSave !== false) {
    const answer = (await prompt.ask("Save this in qualis.config.json? [Y/n] ")).trim().toLowerCase();

    save = answer === "" || answer === "y" || answer === "yes" || answer === "s" || answer === "si" || answer === "sì";
  }

  return { choice, save };
}

/** The configuration with the choice applied: `layout: "project"`, or a `solution` section. */
export function applyChoice(config: QualisConfig, choice: LayoutChoice): QualisConfig {
  const { layout: _layout, solution: _solution, ...rest } = config;

  if (choice.as === "project") {
    return { ...rest, layout: "project" };
  }

  return { ...rest, solution: { ...(choice.name && { name: choice.name }), ...(choice.projects && { projects: choice.projects }) } };
}

/** Writes the choice into the root's configuration file (created when there is none); returns its path. */
export function saveChoice(baseDir: string, configFile: string | null, choice: LayoutChoice): string {
  const file = configFile ?? path.join(baseDir, CONFIG_FILE_NAMES[0]);
  const current = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as QualisConfig) : {};
  const next = applyChoice(current, choice);
  // Keep `$schema` first and put the layout right after the project, where a reader looks for it.
  const ordered: Record<string, unknown> = {};

  for (const key of ["$schema", "project", "layout", "solution"]) {
    if (key in next) {
      ordered[key] = next[key as keyof QualisConfig];
    }
  }

  for (const [key, value] of Object.entries(next)) {
    if (!(key in ordered)) {
      ordered[key] = value;
    }
  }

  writeFileSync(file, JSON.stringify(ordered, null, 2) + "\n");

  return file;
}

export type LayoutDecision =
  | { kind: "project" }
  | { kind: "solution"; plan: Extract<LayoutPlan, { kind: "solution" }>; parent: ParentConfig }
  | { kind: "exit"; code: number };

/**
 * Decides whether `analyze` runs on one project or on a solution: `--as`/`--projects`, then the configuration,
 * then the question (or exit 2 when nobody can answer).
 */
export async function decideLayout(
  baseDir: string,
  options: { configFile?: string; as?: string; projects?: string[]; interactive: boolean; prompt?: () => Prompt },
): Promise<LayoutDecision> {
  if (options.as !== undefined && options.as !== "project" && options.as !== "solution") {
    throw new Error(`--as must be "project" or "solution", not "${options.as}"`);
  }

  const file = options.configFile ? path.resolve(options.configFile) : findConfigFile(baseDir);

  if (options.configFile && !existsSync(file!)) {
    throw new Error(`Configuration file not found: ${options.configFile}`);
  }

  let config: QualisConfig = file ? readConfigFile(file) : {};
  const override: LayoutOverride = {
    ...(options.as !== undefined && { as: options.as as "project" | "solution" }),
    ...(options.projects && { projects: options.projects }),
  };
  let plan = await planLayout(baseDir, config, override);

  if (plan.kind === "ask") {
    if (!options.interactive) {
      process.stderr.write(red(undecidedMessage(plan.detection)));

      return { kind: "exit", code: 2 };
    }

    const prompt = (options.prompt ?? terminalPrompt)();
    let answer: { choice: LayoutChoice; save: boolean };

    try {
      answer = await askLayout(plan.detection, prompt);
    } finally {
      prompt.close();
    }

    if (answer.save) {
      const saved = saveChoice(baseDir, file, answer.choice);

      process.stdout.write(dim(`Saved in ${path.relative(process.cwd(), saved) || saved}\n`));
      config = readConfigFile(saved);
    } else {
      config = applyChoice(config, answer.choice);
    }

    plan = await planLayout(baseDir, config, {});
  }

  if (plan.kind === "project") {
    return { kind: "project" };
  }

  if (plan.kind === "ask") {
    throw new Error("internal error: the layout is still undecided");
  }

  return { kind: "solution", plan, parent: { dir: path.resolve(baseDir), file, config } };
}

const RATING_COLOR: Record<Rating, (s: string) => string> = { A: green, B: green, C: yellow, D: red, E: red };
const ORDER: Rating[] = ["A", "B", "C", "D", "E"];

/** Issue lines of a member, with paths from the solution root. */
const memberIssueLines = (memberPath: string, report: Report) =>
  issueLines({ ...report, issues: report.issues.map((i) => ({ ...i, path: `${memberPath}/${i.path}` })) });

interface MemberResult {
  path: string;
  name: string;
  report: Report | null;
  written: string[];
  error?: string;
}

/** The solution summary after its analysis: one line per member, worst ratings and weighted coverage. */
export function solutionSummary(name: string, results: MemberResult[]): string {
  const analysed = results.filter((r): r is MemberResult & { report: Report } => r.report !== null);
  const failing = analysed.filter((r) => r.report.qualityGate.status === "failed");
  const errors = results.filter((r) => r.report === null);
  const out: string[] = [""];
  const gates = failing.length
    ? red(`${failing.length} of ${analysed.length} quality gates failing: ${failing.map((r) => r.report.project.name).join(", ")}`)
    : green(`all ${analysed.length} quality gates passed`);

  out.push(`${bold(name)}  ${dim(`${results.length} projects ·`)} ${gates}${errors.length ? red(` · ${errors.length} not analysed`) : ""}`);

  if (analysed.length) {
    const worst = (k: "reliability" | "security" | "maintainability") =>
      analysed.map((r) => r.report.measures.overall.ratings[k]).reduce((w, r) => (ORDER.indexOf(r) > ORDER.indexOf(w) ? r : w), "A" as Rating);
    let toCover = 0;
    let covered = 0;
    let withCoverage = 0;

    for (const r of analysed) {
      const c = r.report.measures.overall.coverage;

      if (c) {
        withCoverage++;
        toCover += c.linesToCover + c.conditionsToCover;
        covered += c.coveredLines + c.coveredConditions;
      }
    }

    const coverage =
      toCover > 0
        ? `${((covered / toCover) * 100).toFixed(1)}% ${dim(withCoverage === analysed.length ? "(weighted)" : `(weighted, ${withCoverage} of ${analysed.length} projects with coverage)`)}`
        : dim("no coverage report");

    out.push(`  Reliability ${worst("reliability")} · Security ${worst("security")} · Maintainability ${worst("maintainability")} ${dim("(worst of the projects)")} · Coverage ${coverage}`);
  }

  out.push("");
  const width = Math.max(7, ...results.map((r) => (r.report?.project.name ?? r.name).length));

  out.push(dim(`  ${"Project".padEnd(width)}  Gate  Rel Sec Mnt  Coverage  Issues  Report`));

  for (const r of results) {
    if (!r.report) {
      out.push(`  ${r.name.padEnd(width)}  ${red("error")} ${dim(r.error ?? "")}`);
      continue;
    }

    const m = r.report.measures.overall;
    const gate = r.report.qualityGate.status === "passed" ? green("✓   ") : red("✗   ");
    const rating = (x: Rating) => RATING_COLOR[x](x);
    const cov = m.coverage?.coverage == null ? "–" : `${m.coverage.coverage.toFixed(1)}%`;
    const report = r.written.find((w) => w.endsWith(".json")) ?? r.written[0] ?? "";

    out.push(
      `  ${r.report.project.name.padEnd(width)}  ${gate}  ${rating(m.ratings.reliability)}   ${rating(m.ratings.security)}   ${rating(m.ratings.maintainability)}  ${cov.padStart(8)}  ${String(m.issues.total).padStart(6)}  ${dim(report)}`,
    );
  }

  out.push("");

  return out.join("\n");
}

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
