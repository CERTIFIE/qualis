import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import type { LinterConfig, LinterId } from "./linter-config.js";

/** A configuration file a linter reads, and whether reading it runs code. */
type Candidate = {
  linter: LinterId;
  file: string;
  executable: boolean;
  /** For a file that may exist for other reasons (package.json, .editorconfig): whether it configures the linter. */
  configures?: (content: string) => boolean;
};

/**
 * Finds the linter configurations of a project folder: ESLint, Oxlint and the .NET analyzers. A team that configured
 * a linter chose its rules; Qualis follows that choice for the rules it shares with the linter.
 */
export class LinterDetector {
  private static readonly SCRIPT_EXTENSIONS: readonly string[] = ["js", "mjs", "cjs", "ts", "mts", "cts"];

  private static readonly CANDIDATES: readonly Candidate[] = [
    ...LinterDetector.SCRIPT_EXTENSIONS.map((ext) => ({
      linter: "eslint" as const,
      file: `eslint.config.${ext}`,
      executable: true,
    })),
    ...["js", "cjs"].map((ext) => ({ linter: "eslint" as const, file: `.eslintrc.${ext}`, executable: true })),
    ...["yaml", "yml", "json", ""].map((ext) => ({
      linter: "eslint" as const,
      file: ext ? `.eslintrc.${ext}` : ".eslintrc",
      executable: false,
    })),
    {
      linter: "eslint",
      file: "package.json",
      executable: false,
      configures: (content) => LinterDetector.hasEslintConfig(content),
    },
    { linter: "oxlint", file: ".oxlintrc.json", executable: false },
    ...LinterDetector.SCRIPT_EXTENSIONS.map((ext) => ({
      linter: "oxlint" as const,
      file: `oxlint.config.${ext}`,
      executable: true,
    })),
    ...[".editorconfig", ".globalconfig"].map((file) => ({
      linter: "dotnet" as const,
      file,
      executable: false,
      configures: (content: string) =>
        content.split("\n").some((line) => line.trimStart().startsWith("dotnet_diagnostic.")),
    })),
  ];

  /** The linter configurations in `folder`, in the order the linters look for them. */
  static detect(folder: string): LinterConfig[] {
    const found: LinterConfig[] = [];

    for (const candidate of LinterDetector.CANDIDATES) {
      const content = LinterDetector.read(path.join(folder, candidate.file));

      if (content === null || (candidate.configures && !candidate.configures(content))) {
        continue;
      }

      found.push({ linter: candidate.linter, file: candidate.file, executable: candidate.executable });
    }

    return found;
  }

  /** The text of a regular file, or null when there is none. */
  private static read(file: string): string | null {
    try {
      return statSync(file).isFile() ? readFileSync(file, "utf8") : null;
    } catch {
      return null;
    }
  }

  /** Whether a package.json has an `eslintConfig` section. */
  private static hasEslintConfig(content: string): boolean {
    try {
      const manifest: unknown = JSON.parse(content);

      return typeof manifest === "object" && manifest !== null && "eslintConfig" in manifest;
    } catch {
      return false;
    }
  }
}
