import type { Report } from "@qualis/schema";
import { Style } from "../terminal/style.js";
import { DiagnosticGroups } from "./diagnostic-groups.js";

type Diagnostics = Report["diagnostics"];

/** The errors and warnings of the analysis in the summary of a report. */
export class DiagnosticsSection {
  /** How many distinct errors and warnings are listed before pointing to the report. */
  private static readonly MAX_LISTED = 12;

  static lines(diagnostics: Diagnostics): string[] {
    const errors = diagnostics.filter((d) => d.level === "error");
    const warnings = diagnostics.filter((d) => d.level === "warning");

    if (errors.length === 0 && warnings.length === 0) {
      return [];
    }

    return ["", ...DiagnosticsSection.errors(errors), ...DiagnosticsSection.warnings(warnings)];
  }

  private static errors(errors: Diagnostics): string[] {
    if (errors.length === 0) {
      return [];
    }

    const groups = DiagnosticGroups.lines(errors);
    const lines = [`${errors.length} analysis error(s):`, ...DiagnosticsSection.listed(groups)];
    const more = groups.length > DiagnosticsSection.MAX_LISTED ? ["  … see diagnostics in the report"] : [];

    return [...lines.map((line) => Style.red(line)), ...more.map((line) => Style.dim(line))];
  }

  /** The warnings; the security ones are only counted, because they are printed before the summary. */
  private static warnings(warnings: Diagnostics): string[] {
    const others = warnings.filter((d) => d.source !== "security");
    const security = warnings.length - others.length;
    const lines: string[] = [];

    if (others.length > 0) {
      const groups = DiagnosticGroups.lines(others);
      const more = groups.length - DiagnosticsSection.MAX_LISTED;

      lines.push(Style.yellow(`${warnings.length} warning(s):`));
      lines.push(...DiagnosticsSection.listed(groups).map((line) => Style.yellow(line)));

      if (more > 0) {
        lines.push(Style.dim(`  … ${more} more in the diagnostics of the report`));
      }
    }

    if (security > 0) {
      lines.push(Style.yellow(`${security} security warning(s)`) + Style.dim(" – listed above"));
    }

    return lines;
  }

  private static listed(groups: readonly string[]): string[] {
    return groups.slice(0, DiagnosticsSection.MAX_LISTED).map((line) => `  ${line}`);
  }
}
