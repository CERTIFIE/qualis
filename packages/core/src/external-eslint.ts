// Importer of ESLint JSON reports.
import { externalRuleId, normalizeRange, projectPath } from "./external-model.js";
import type { ExternalImport, Json } from "./external-model.js";

function eslintHelpUri(ruleId: string): string | undefined {
  if (!ruleId.includes("/")) {
    return `https://eslint.org/docs/latest/rules/${ruleId}`;
  }

  if (ruleId.startsWith("@typescript-eslint/")) {
    return `https://typescript-eslint.io/rules/${ruleId.slice("@typescript-eslint/".length)}`;
  }

  return undefined;
}

export function importEslint(data: Json[], report: string, baseDir: string, roots: string[], out: ExternalImport): void {
  let parseErrors = 0;
  const missing = new Set<string>();

  for (const file of data) {
    if (typeof file?.filePath !== "string" || !Array.isArray(file.messages)) {
      continue;
    }

    const rel = projectPath(file.filePath, baseDir, roots);

    for (const m of file.messages as Json[]) {
      if (!m.ruleId) {
        if (m.fatal) {
          parseErrors++;
        }

        continue;
      }

      // An eslint-disable comment naming a rule the configuration does not load: a configuration problem, not an issue.
      if (/^Definition for rule '.+' was not found/.test(String(m.message))) {
        missing.add(m.ruleId);
        continue;
      }

      if (rel === null) {
        out.outside++;
        continue;
      }

      const id = externalRuleId("ESLint", m.ruleId);

      if (!out.rules.has(id)) {
        const helpUri = eslintHelpUri(m.ruleId);

        out.rules.set(id, { id, tool: "ESLint", ruleId: m.ruleId, name: m.ruleId, ...(helpUri && { helpUri }), security: /(^|\/)security\//.test(m.ruleId) });
      }

      out.findings.push({
        id,
        path: rel,
        range: normalizeRange(m.line, m.column, m.endLine, m.endColumn),
        message: String(m.message ?? m.ruleId),
        level: m.severity === 2 ? "error" : "warning",
      });
    }
  }

  if (missing.size > 0) {
    out.warnings.push(`${report}: comments name ESLint rules the configuration does not define (${[...missing].sort().join(", ")}); ignored`);
  }

  if (parseErrors > 0) {
    out.warnings.push(`${report}: ESLint could not parse ${parseErrors} file(s); their issues are missing`);
  }
}
