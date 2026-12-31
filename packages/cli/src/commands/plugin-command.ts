import { existsSync } from "node:fs";
import path from "node:path";
import { PluginCheck } from "@qualis/core";
import type { PluginReference } from "@qualis/schema";
import { ExitCodes } from "../exit-codes.js";
import { SafeText } from "../terminal/safe-text.js";
import { Style } from "../terminal/style.js";

/**
 * `qualis plugin check <module>` and `qualis plugin check --command <program> [args…]`: checks a plugin against the
 * contract of the language plugin guide, for its author.
 */
export class PluginCommand {
  static readonly USAGE =
    "Usage: qualis plugin check <module>\n       qualis plugin check --command <program> [args...]\n";

  constructor(
    private readonly resolveFrom: string[],
    private readonly out: (text: string) => void = (text) => void process.stdout.write(text),
  ) {}

  /** Runs the subcommand; returns the exit code: 0 when the plugin keeps the contract, 1 when not, 2 for usage. */
  async run(args: readonly string[]): Promise<number> {
    const [subcommand, ...rest] = args;
    const reference = PluginCommand.referenceOf(rest);

    if (subcommand === "--help" || subcommand === "-h" || rest[0] === "--help" || rest[0] === "-h") {
      this.out(PluginCommand.USAGE);

      return ExitCodes.ok;
    }

    if (subcommand !== "check" || reference === null) {
      this.out(PluginCommand.USAGE);

      return ExitCodes.error;
    }

    const report = await new PluginCheck(reference, { baseDir: process.cwd(), resolveFrom: this.resolveFrom }).run();

    for (const finding of report.findings) {
      this.out(
        `${finding.level === "error" ? Style.red("✗") : Style.yellow("!")} ${SafeText.lines(finding.message)}\n`,
      );
    }

    const errors = report.findings.filter((f) => f.level === "error").length;
    const checked = PluginCommand.checked(report.checked.length, report.findings.length - errors);

    if (errors === 0) {
      this.out(`${Style.green("✓")} ${Style.bold("The plugin keeps the contract")} ${checked}\n`);

      return ExitCodes.ok;
    }

    this.out(`${Style.bold(PluginCommand.count(errors, "problem"))} ${checked}\n`);

    return ExitCodes.gateFailed;
  }

  /** What was checked, as the last line of the result says it. */
  private static checked(rules: number, warnings: number): string {
    const notes = warnings > 0 ? `, ${PluginCommand.count(warnings, "warning")}` : "";

    return Style.dim(`(${PluginCommand.count(rules, "rule")} checked${notes})`);
  }

  private static count(n: number, noun: string): string {
    return `${n} ${noun}${n === 1 ? "" : "s"}`;
  }

  /** The plugin the arguments name: a module (a path or a package), or a program with its arguments. */
  private static referenceOf(args: readonly string[]): PluginReference | null {
    const [first, ...rest] = args;

    if (first === "--command") {
      const [command, ...commandArgs] = rest;

      return command ? { command, args: commandArgs } : null;
    }

    if (first === undefined || rest.length > 0) {
      return null;
    }

    // A file that exists is the module to check, also written without ./ (src/index.ts); anything else is a package.
    return existsSync(first) || first.startsWith(".") || path.isAbsolute(first)
      ? { module: path.resolve(first) }
      : first;
  }
}
