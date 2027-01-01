import { CodeReads } from "./code-reads.js";
import { EnvironmentLanguages } from "./environment-languages.js";
import type { EnvironmentRead } from "./environment-read.js";
import { TemplateReads } from "./template-reads.js";

/** Finds the environment variables a file reads or describes. */
export class EnvironmentScanner {
  /** The files that can be scanned. */
  static readonly PATTERNS: readonly string[] = [...EnvironmentLanguages.patterns(), ...TemplateReads.PATTERNS];

  /** Set by the operating system, the terminal or the pipeline, not by who deploys. */
  private static readonly GIVEN: ReadonlySet<string> = new Set(
    [
      "PATH HOME USER USERNAME LOGNAME SHELL PWD HOSTNAME LANG LC_ALL TMPDIR TEMP TMP TERM COLORTERM COLUMNS",
      "USERPROFILE APPDATA LOCALAPPDATA PROGRAMFILES PROGRAMDATA SYSTEMROOT WINDIR COMSPEC PATHEXT",
      "NO_COLOR FORCE_COLOR CI GITHUB_ACTIONS",
    ].flatMap((names) => names.split(" ")),
  );

  static scan(file: string, content: string): EnvironmentRead[] {
    const language = EnvironmentLanguages.of(file);
    const reads = language ? CodeReads.find(content, language) : TemplateReads.find(file, content);

    return reads.filter(({ name }) => name === null || !EnvironmentScanner.GIVEN.has(name.toUpperCase()));
  }
}
