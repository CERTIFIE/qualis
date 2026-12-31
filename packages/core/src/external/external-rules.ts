import { Strings } from "../strings.js";
import type { ExternalLevel } from "./external-finding.js";

/** The rules of other tools in Qualis: their ids and levels. */
export class ExternalRules {
  private static readonly LEVEL_RANK: Readonly<Record<ExternalLevel, number>> = {
    none: 0,
    note: 1,
    warning: 2,
    error: 3,
  };

  /** Qualis id of a rule of another tool: `external:<tool>:<rule>`. */
  static id(tool: string, ruleId: string): string {
    return `external:${ExternalRules.slug(tool)}:${ruleId}`;
  }

  /** Whether a tool is the C# or Visual Basic compiler (a build error log). */
  static isCompiler(tool: string): boolean {
    return ExternalRules.slug(tool) === "roslyn";
  }

  /** The higher of two levels. */
  static maxLevel(a: ExternalLevel, b: ExternalLevel): ExternalLevel {
    return ExternalRules.LEVEL_RANK[a] >= ExternalRules.LEVEL_RANK[b] ? a : b;
  }

  /** A level a report wrote, or `warning` for anything else. */
  static level(value: string | undefined): ExternalLevel {
    return ExternalRules.isLevel(value) ? value : "warning";
  }

  private static isLevel(value: string | undefined): value is ExternalLevel {
    return value !== undefined && Object.hasOwn(ExternalRules.LEVEL_RANK, value);
  }

  /** Short lowercase name of a tool, used in rule ids; the compilers' localised names are all `roslyn`. */
  private static slug(tool: string): string {
    // The name is localised: "Compilatore Microsoft (R) Visual C#".
    if (/visual (c#|basic)|roslyn/i.test(tool)) {
      return "roslyn";
    }

    const slug = Strings.trimChar(tool.toLowerCase().replaceAll(/[^a-z0-9._-]+/g, "-"), "-", { start: false });
    const start = slug.search(/[a-z0-9]/);

    // A slug starts with a letter or a digit.
    return start === -1 ? "tool" : slug.slice(start);
  }
}
