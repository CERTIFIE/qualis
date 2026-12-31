import { ExternalRules } from "./external-rules.js";
import type { ExternalImport } from "./external-import.js";
import type { JsonNode } from "./json-node.js";
import { ReportLocations } from "./report-locations.js";

/** An ESLint JSON report (`eslint -f json`): an array of files, each with its messages. */
export class EslintReport {
  private parseErrors = 0;
  private readonly missing = new Set<string>();

  private constructor(
    private readonly locations: ReportLocations,
    private readonly out: ExternalImport,
  ) {}

  /** Adds the issues of a report to `out`; `name` is how warnings call the report. */
  static read(files: JsonNode[], name: string, locations: ReportLocations, out: ExternalImport): void {
    const report = new EslintReport(locations, out);

    for (const file of files) {
      report.readFile(file);
    }

    if (report.missing.size > 0) {
      const rules = [...report.missing].sort((a, b) => a.localeCompare(b, "en")).join(", ");

      out.warnings.push(`${name}: comments name ESLint rules the configuration does not define (${rules}); ignored`);
    }

    if (report.parseErrors > 0) {
      out.warnings.push(`${name}: ESLint could not parse ${report.parseErrors} file(s); their issues are missing`);
    }
  }

  /** Where ESLint documents a rule: its own rules and typescript-eslint's. */
  private static helpUri(ruleId: string): string | undefined {
    if (!ruleId.includes("/")) {
      return `https://eslint.org/docs/latest/rules/${ruleId}`;
    }

    return ruleId.startsWith("@typescript-eslint/")
      ? `https://typescript-eslint.io/rules/${ruleId.slice("@typescript-eslint/".length)}`
      : undefined;
  }

  private readFile(file: JsonNode): void {
    const filePath = file.get("filePath").string();

    if (filePath === undefined || !file.get("messages").isArray) {
      return;
    }

    const rel = this.locations.projectPath(filePath);

    for (const message of file.get("messages").items()) {
      this.readMessage(message, rel);
    }
  }

  private readMessage(m: JsonNode, rel: string | null): void {
    const ruleId = m.get("ruleId").string();
    const text = m.get("message").string();

    if (!ruleId) {
      this.parseErrors += m.get("fatal").value === true ? 1 : 0;

      return;
    }

    // An eslint-disable comment naming a rule the configuration does not load: a configuration problem, not an issue.
    if (/^Definition for rule '.+' was not found/.test(text ?? "")) {
      this.missing.add(ruleId);

      return;
    }

    if (rel === null) {
      this.out.outside++;

      return;
    }

    const id = ExternalRules.id("ESLint", ruleId);
    const helpUri = EslintReport.helpUri(ruleId);

    if (!this.out.rules.has(id)) {
      this.out.rules.set(id, {
        id,
        tool: "ESLint",
        ruleId,
        name: ruleId,
        ...(helpUri && { helpUri }),
        security: /(^|\/)security\//.test(ruleId),
      });
    }

    this.out.findings.push({
      id,
      path: rel,
      range: ReportLocations.range(
        m.get("line").value,
        m.get("column").value,
        m.get("endLine").value,
        m.get("endColumn").value,
      ),
      message: text ?? ruleId,
      level: m.get("severity").value === 2 ? "error" : "warning",
    });
  }
}
