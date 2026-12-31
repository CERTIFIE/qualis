import { existsSync } from "node:fs";
import path from "node:path";
import {
  ConfigFiles,
  GitIgnore,
  ProjectDetector,
  SolutionLayout,
  type LayoutPlan,
  type ParentConfig,
  type ProjectDetection,
} from "@qualis/core";
import type { QualisConfig } from "@qualis/schema";
import { ExitCodes } from "../exit-codes.js";
import type { Prompt } from "../terminal/prompt.js";
import { SafeText } from "../terminal/safe-text.js";
import { ShownPath } from "../terminal/shown-path.js";
import { Style } from "../terminal/style.js";
import { TerminalPrompt } from "../terminal/terminal-prompt.js";
import { LayoutConfig } from "./layout-config.js";
import { LayoutFlags } from "./layout-flags.js";
import { LayoutQuestion } from "./layout-question.js";

/** One project, a solution with its members, or nothing to analyse until somebody decides. */
export type LayoutDecision =
  | { kind: "project" }
  | { kind: "solution"; plan: Extract<LayoutPlan, { kind: "solution" }>; parent: ParentConfig }
  | { kind: "exit"; code: number };

/**
 * Decides whether `analyze` runs on one project or on a solution (docs/content/several-projects.md): `--as` and
 * `--projects`, then the configuration, then the question.
 */
export class LayoutDecider {
  static async decide(
    baseDir: string,
    options: { configFile?: string; as?: string; projects?: string[]; interactive: boolean; prompt?: () => Prompt },
  ): Promise<LayoutDecision> {
    const as = LayoutFlags.layout(options.as);
    const file = LayoutDecider.configFile(baseDir, options.configFile);
    const parent = { dir: path.resolve(baseDir), file, config: file ? ConfigFiles.read(file) : {} };
    const plan = await SolutionLayout.plan(baseDir, parent.config, {
      ...(as !== undefined && { as }),
      ...(options.projects && { projects: options.projects }),
    });

    if (plan.kind !== "ask") {
      return LayoutDecider.decided(plan, parent);
    }

    if (!options.interactive) {
      process.stderr.write(Style.red(LayoutDecider.undecidedMessage(plan.detection)));

      return { kind: "exit", code: ExitCodes.error };
    }

    const open = options.prompt ?? (() => new TerminalPrompt());
    const config = await LayoutDecider.answered(baseDir, parent, plan.detection, open());

    return LayoutDecider.decided(await SolutionLayout.plan(baseDir, config, {}), { ...parent, config });
  }

  private static configFile(baseDir: string, explicit: string | undefined): string | null {
    if (!explicit) {
      return ConfigFiles.find(baseDir);
    }

    const file = path.resolve(explicit);

    if (!existsSync(file)) {
      throw new Error(`Configuration file not found: ${explicit}`);
    }

    return file;
  }

  private static decided(plan: LayoutPlan, parent: ParentConfig): LayoutDecision {
    if (plan.kind === "ask") {
      throw new Error("internal error: the layout is still undecided");
    }

    return plan.kind === "project" ? { kind: "project" } : { kind: "solution", plan, parent };
  }

  /** Asks the question; returns the configuration with the answer, which is saved when the person wants it. */
  private static async answered(
    baseDir: string,
    parent: ParentConfig,
    detection: ProjectDetection,
    prompt: Prompt,
  ): Promise<QualisConfig> {
    const { choice, save } = await LayoutDecider.ask(detection, prompt);

    if (!save) {
      return LayoutConfig.apply(parent.config, choice);
    }

    const saved = LayoutConfig.save(baseDir, parent.file, choice);

    process.stdout.write(Style.dim(`Saved in ${SafeText.line(ShownPath.of(saved))}\n`));

    if (parent.file === null && (await GitIgnore.addResults(baseDir))) {
      process.stdout.write(Style.dim("Added .qualis/ to .gitignore\n"));
    }

    return ConfigFiles.read(saved);
  }

  private static async ask(detection: ProjectDetection, prompt: Prompt): ReturnType<typeof LayoutQuestion.ask> {
    try {
      return await LayoutQuestion.ask(detection, prompt);
    } finally {
      prompt.close();
    }
  }

  /** The error of `analyze` without a terminal and without a saved choice. */
  private static undecidedMessage(detection: ProjectDetection): string {
    const members = ProjectDetector.defaultMembers(detection).map((m) => SafeText.line(m.path));

    return (
      `error: this folder contains ${members.length} projects (${members.join(", ")}).\n` +
      `Decide how to analyse it, either in qualis.config.json ("layout": "project", or a "solution" section)\n` +
      `or on the command line: qualis analyze --as project | --as solution [--projects <glob,...>]\n` +
      "Run `qualis init` in a terminal to choose interactively.\n"
    );
  }
}
