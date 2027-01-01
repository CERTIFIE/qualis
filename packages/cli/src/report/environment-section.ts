import type { EnvironmentReference, EnvironmentReport, EnvironmentVariable } from "@qualis/schema";
import { SafeText } from "../terminal/safe-text.js";
import { Style } from "../terminal/style.js";

/** The environment variables to set before a deploy, in the summary of a report. */
export class EnvironmentSection {
  /** The reads without a name that are shown; the variables are shown all. */
  private static readonly MAX_UNNAMED = 5;

  static lines(environment: EnvironmentReport | undefined): string[] {
    if (!environment || environment.variables.length + environment.unnamedReads.length === 0) {
      return [];
    }

    const { variables, unnamedReads } = environment;
    const width = Math.max(0, ...variables.map(({ name }) => SafeText.line(name).length));
    const required = variables.filter((v) => !v.hasDefault);
    const optional = variables.filter((v) => v.hasDefault);

    return [
      "",
      ...EnvironmentSection.title(variables),
      ...EnvironmentSection.group("No default in the code", required, width),
      ...EnvironmentSection.group("With a default in the code", optional, width),
      ...EnvironmentSection.unnamed(unnamedReads),
    ];
  }

  private static title(variables: readonly EnvironmentVariable[]): string[] {
    if (variables.length === 0) {
      return [Style.bold("Environment variables")];
    }

    const added = variables.filter((v) => v.isNew).length;
    const isNew = added > 0 ? Style.yellow(`, ${added} added by the new code`) : "";

    return [
      `${Style.bold("Environment variables")}  ${variables.length} read by the code${isNew}`,
      "  Make sure that they all have a value in the environment you deploy to.",
    ];
  }

  private static group(title: string, variables: readonly EnvironmentVariable[], width: number): string[] {
    if (variables.length === 0) {
      return [];
    }

    return [Style.dim(`  ${title}`), ...variables.map((v) => EnvironmentSection.variable(v, width))];
  }

  private static variable({ name, isNew, references }: EnvironmentVariable, width: number): string {
    const [first, ...others] = references;
    const where = first ? EnvironmentSection.place(first) : "";
    const more = others.length > 0 ? ` (+${others.length})` : "";
    const mark = isNew ? Style.yellow("new") : "   ";

    return `    ${mark} ${SafeText.line(name).padEnd(width)}  ${Style.dim(where + more)}`;
  }

  /** What the list cannot hold: whoever deploys looks at the code. */
  private static unnamed(reads: readonly EnvironmentReference[]): string[] {
    if (reads.length === 0) {
      return [];
    }

    const shown = reads.slice(0, EnvironmentSection.MAX_UNNAMED).map((read) => EnvironmentSection.place(read));
    const more = reads.length > shown.length ? ` and ${reads.length - shown.length} more` : "";

    return [Style.yellow(`  Variables read without writing their name, to check by hand: ${shown.join(", ")}${more}`)];
  }

  private static place({ path, line }: EnvironmentReference): string {
    return `${SafeText.line(path)}:${line}`;
  }
}
