import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { ConfigDefaults, GitIgnore, ProjectDetector, SolutionLayout, type ProjectDetection } from "@qualis/core";
import type { QualisConfig } from "@qualis/schema";
import { ExitCodes } from "../exit-codes.js";
import type { LayoutChoice } from "../solution/layout-choice.js";
import { LayoutConfig } from "../solution/layout-config.js";
import { LayoutFlags } from "../solution/layout-flags.js";
import { LayoutQuestion } from "../solution/layout-question.js";
import { ProjectList } from "../solution/project-list.js";
import { TerminalPrompt } from "../terminal/terminal-prompt.js";

/** `qualis init [dir]`: creates a qualis.config.json with the defaults. */
export class InitCommand {
  /** The configuration schema as published with the documentation (a global install puts nothing in node_modules). */
  private static readonly SCHEMA_URL = "https://certifie.github.io/qualis/schemas/config.schema.json";

  /** Runs the command; returns the exit code. */
  static async run(args: string[]): Promise<number> {
    const { values, positionals } = parseArgs({
      args,
      allowPositionals: true,
      options: { as: { type: "string" }, projects: { type: "string" } },
    });
    const baseDir = path.resolve(positionals[0] ?? ".");
    const existing = ConfigDefaults.FILE_NAMES.map((n) => path.join(baseDir, n)).find((f) => existsSync(f));

    if (existing) {
      process.stderr.write(`${existing} already exists.\n`);

      return ExitCodes.error;
    }

    // Several projects in the folder: the same question as analyze, answered here once (docs/content/several-projects.md).
    const { choice, note } = await InitCommand.layout(
      baseDir,
      LayoutFlags.layout(values.as),
      LayoutFlags.projects(values.projects),
    );

    InitCommand.write(baseDir, choice);

    if (await GitIgnore.addResults(baseDir)) {
      process.stdout.write("Added .qualis/ to .gitignore\n");
    }

    if (note) {
      process.stderr.write(note);
    }

    return ExitCodes.ok;
  }

  private static write(baseDir: string, choice: LayoutChoice | undefined): void {
    const file = path.join(baseDir, ConfigDefaults.FILE_NAMES[0]);
    const defaults = InitCommand.defaults(baseDir);
    const config = choice ? LayoutConfig.apply(defaults, choice) : defaults;
    const solution = config.solution ? ` (solution "${config.solution.name}")` : "";

    writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
    process.stdout.write(`Created ${path.relative(process.cwd(), file)}${solution}\n`);
  }

  private static defaults(baseDir: string): QualisConfig {
    return {
      $schema: InitCommand.SCHEMA_URL,
      project: { name: path.basename(baseDir) },
      exclude: [],
      coverage: {
        reports: [
          "coverage/lcov.info",
          "**/coverage.cobertura.xml",
          "**/coverage.opencover.xml",
          "**/jacoco.xml",
          "**/jacocoTestReport.xml",
          "coverage.out",
        ],
      },
      tests: { reports: ["**/junit.xml", "**/TestResults/*.trx"] },
      newCode: { reference: "auto" },
      rules: {},
      qualityGate: ConfigDefaults.QUALITY_GATE,
      output: { dir: ".qualis", formats: ["json", "sarif"] },
    };
  }

  /** The layout of the options, or of the answer; a note when the folder has several projects and nobody can answer. */
  private static async layout(
    baseDir: string,
    as: LayoutChoice["as"] | undefined,
    projects: string[] | undefined,
  ): Promise<{ choice?: LayoutChoice; note?: string }> {
    if (as === "project") {
      if (projects) {
        throw new Error("--projects needs --as solution (or no --as)");
      }

      return { choice: { as } };
    }

    if (as === "solution" || projects) {
      return { choice: await InitCommand.solution(baseDir, projects) };
    }

    const detection = await ProjectDetector.detect(baseDir);

    if (!ProjectDetector.hasSeveralProjects(detection)) {
      return {};
    }

    return TerminalPrompt.canAsk()
      ? { choice: await InitCommand.ask(detection) }
      : { note: InitCommand.undecidedNote(detection) };
  }

  private static async solution(baseDir: string, projects: string[] | undefined): Promise<LayoutChoice | undefined> {
    const plan = await SolutionLayout.plan(baseDir, {}, { as: "solution", ...(projects && { projects }) });

    return plan.kind === "solution" ? { as: "solution", name: plan.name, ...(projects && { projects }) } : undefined;
  }

  private static async ask(detection: ProjectDetection): Promise<LayoutChoice> {
    const prompt = new TerminalPrompt();

    try {
      return (await LayoutQuestion.ask(detection, prompt, { askSave: false })).choice;
    } finally {
      prompt.close();
    }
  }

  private static undecidedNote(detection: ProjectDetection): string {
    return (
      `This folder contains several projects:\n${ProjectList.text(detection)}\n` +
      `Set "layout": "project" or a "solution" section in ${ConfigDefaults.FILE_NAMES[0]}, or run qualis init --as project | --as solution.\n`
    );
  }
}
