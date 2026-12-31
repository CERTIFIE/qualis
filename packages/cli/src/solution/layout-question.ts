import { ProjectDetector, SolutionLayout, type ProjectDetection } from "@qualis/core";
import type { Prompt } from "../terminal/prompt.js";
import type { LayoutChoice } from "./layout-choice.js";
import { ProjectList } from "./project-list.js";
import { ProjectSelection } from "./project-selection.js";

/** The question of docs/content/several-projects.md: one report for the folder, or one per project. */
export class LayoutQuestion {
  private static readonly OPTIONS: readonly string[] = ["1", "2", "3"];
  private static readonly YES: readonly string[] = ["", "y", "yes", "s", "si", "sì"];

  private constructor(
    private readonly detection: ProjectDetection,
    private readonly prompt: Prompt,
  ) {}

  /** Asks the question; returns the choice and whether to save it. */
  static async ask(
    detection: ProjectDetection,
    prompt: Prompt,
    options: { askSave?: boolean } = {},
  ): Promise<{ choice: LayoutChoice; save: boolean }> {
    const question = new LayoutQuestion(detection, prompt);
    const choice = await question.choice();
    const save = options.askSave !== false && (await question.save());

    return { choice, save };
  }

  private async choice(): Promise<LayoutChoice> {
    const option = await this.option();

    if (option === "1") {
      return { as: "project" };
    }

    const { defaultName } = this.detection;
    const chosen = option === "3" ? await this.projects() : this.defaultProjects();
    const name = (await this.prompt.ask(`Solution name [${defaultName}]: `)).trim() || defaultName;

    return { as: "solution", name, projects: SolutionLayout.projectPatterns(this.detection, chosen) };
  }

  private async option(): Promise<string> {
    const { prompt, detection } = this;
    const count = ProjectDetector.defaultMembers(detection).length;

    prompt.write(`This folder contains ${count} projects:\n${ProjectList.text(detection)}\n\n`);
    prompt.write("How should Qualis analyse it?\n");
    prompt.write("  1) As one project: one report for the whole folder\n");
    prompt.write("  2) As a solution: one report per project, grouped as a solution\n");
    prompt.write("  3) As a solution, choosing the projects\n");
    let option = "";

    while (!LayoutQuestion.OPTIONS.includes(option)) {
      option = (await prompt.ask("Choice [1-3]: ")).trim();
    }

    return option;
  }

  /** The projects chosen by number, the default ones for an empty answer; asked again until some are chosen. */
  private async projects(): Promise<string[]> {
    const { prompt, detection } = this;
    const preset = detection.candidates.flatMap((c, i) => (c.test ? [] : [i + 1])).join(",");

    prompt.write(`\n${ProjectList.numbered(detection)}\n`);

    for (;;) {
      const answer = (await prompt.ask(`Projects (numbers, e.g. 1,3-4) [${preset}]: `)).trim();
      const selection = answer ? ProjectSelection.parse(answer, detection) : this.defaultProjects();

      if (selection && selection.length > 0) {
        return selection;
      }

      prompt.write("Type the numbers of the projects, separated by commas.\n");
    }
  }

  private defaultProjects(): string[] {
    return ProjectDetector.defaultMembers(this.detection).map((m) => m.path);
  }

  private async save(): Promise<boolean> {
    const answer = await this.prompt.ask("Save this in qualis.config.json? [Y/n] ");

    return LayoutQuestion.YES.includes(answer.trim().toLowerCase());
  }
}
