// Decides how a folder with several projects is analysed: one report or one per project, asking when needed.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { CONFIG_FILE_NAMES, defaultMembers, findConfigFile, planLayout, projectPatterns, readConfigFile, type LayoutOverride, type LayoutPlan, type ParentConfig, type ProjectDetection } from "@qualis/core";
import type { QualisConfig } from "@qualis/schema";
import { dim, red } from "./format.js";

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
