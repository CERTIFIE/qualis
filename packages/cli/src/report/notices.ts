import type { Diagnostic, QualityGateConditionResult, Report } from "@qualis/schema";
import { GithubAnnotation } from "../terminal/github-annotation.js";
import { SafeText } from "../terminal/safe-text.js";
import { Style } from "../terminal/style.js";
import { DiagnosticGroups } from "./diagnostic-groups.js";

/** What goes to stderr whatever the options: errors, security warnings, and what a quiet run could not measure. */
export class Notices {
  /**
   * What `--quiet` still prints: analysis errors (files not analysed) and the gate conditions without data, so that
   * a quiet pipeline never passes without saying what it could not measure. `project` prefixes them in a solution.
   */
  static quiet(report: Report, project = ""): string {
    const where = Notices.prefix(project);
    const errors = DiagnosticGroups.lines(report.diagnostics.filter((d) => d.level === "error"));
    const lines = errors.map((line) => Style.red(`error: ${where}${line}`));

    for (const condition of report.qualityGate.conditions) {
      if (condition.reason !== undefined && condition.onNoData !== "ignore") {
        lines.push(Notices.unmeasured(condition, condition.reason, where));
      }
    }

    return Notices.text(lines);
  }

  /**
   * Security warnings about the analysed project (links that leave it, its own code that was not run, a plugin copy
   * that was ignored), one per line: they are shown even with --quiet, and as annotations on GitHub Actions, so that
   * nobody misses them in a pipeline. `project` prefixes them in a solution.
   */
  static security(report: Report, project = ""): string {
    const found = report.diagnostics.filter((d) => d.source === "security");
    const lines = found.map((d) => Notices.securityLine(d, project));

    if (GithubAnnotation.enabled()) {
      lines.push(...found.map((d) => Notices.securityAnnotation(d, project)));
    }

    return Notices.text(lines);
  }

  /** Says that the result is the one of an earlier analysis, and how to have a new one. */
  static reused({ analysis }: Report): string {
    const date = new Date(analysis.finishedAt).toLocaleString();

    return Notices.text([
      Style.yellow(`Nothing has changed since the analysis of ${date}: this is its result (--force to analyse again).`),
    ]);
  }

  /** Secrets and personal data in the files of a solution that no report covers, one line for each place. */
  static uncovered(places: readonly string[]): string {
    const lines = places.map((place) => `${place}. The file belongs to no analysed project, so no report shows it.`);
    const annotations = GithubAnnotation.enabled() ? lines.map((line) => GithubAnnotation.securityWarning(line)) : [];

    return Notices.text([...lines.map((line) => Style.yellow(SafeText.line(`security: ${line}`))), ...annotations]);
  }

  /** An error, also as an annotation on GitHub Actions. */
  static error(message: string): string {
    const lines = [Style.red(`error: ${SafeText.lines(message)}`)];

    if (GithubAnnotation.enabled()) {
      lines.push(GithubAnnotation.error(message));
    }

    return Notices.text(lines);
  }

  private static unmeasured(condition: QualityGateConditionResult, reason: string, where: string): string {
    const scope = condition.scope === "new" ? "new code" : "overall";
    const verdict = condition.onNoData === "fail" ? "fails the gate" : "not evaluated";

    return Style.yellow(`quality gate: ${where}${condition.metric} (${scope}) ${verdict}: ${SafeText.line(reason)}`);
  }

  private static securityLine(diagnostic: Diagnostic, project: string): string {
    const file = Notices.prefix(diagnostic.path);

    return Style.yellow(SafeText.lines(`security: ${Notices.prefix(project)}${file}${diagnostic.message}`));
  }

  private static securityAnnotation({ path, message }: Diagnostic, project: string): string {
    const text = `${Notices.prefix(project)}${message}`;

    if (!path) {
      return GithubAnnotation.securityWarning(text);
    }

    return GithubAnnotation.securityWarning(text, project ? `${project}/${path}` : path);
  }

  private static prefix(name: string | undefined): string {
    return name ? `${name}: ` : "";
  }

  private static text(lines: readonly string[]): string {
    return lines.map((line) => `${line}\n`).join("");
  }
}
