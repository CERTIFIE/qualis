import { realpathSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { relativeTo } from "./paths.js";
import type { ExternalImport, ExternalReportInput, Json } from "./external-model.js";
import { importSarif } from "./external-sarif.js";
import { importEslint } from "./external-eslint.js";

export { isCompiler } from "./external-sarif.js";
export { maxLevel, toolSlug, externalRuleId } from "./external-model.js";
export type { ExternalLevel, ExternalFinding, ExternalRuleInfo, ExternalImport, ExternalReportInput } from "./external-model.js";

/** Reads SARIF (2.1.0 and 1.0) and ESLint JSON reports. */
export async function importExternalIssues(reports: (string | ExternalReportInput)[], baseDir: string): Promise<ExternalImport> {
  const out: ExternalImport = { findings: [], rules: new Map(), outside: 0, otherProject: 0, warnings: [] };
  const roots = [baseDir];

  try {
    const real = realpathSync(baseDir);

    if (real !== baseDir) {
      roots.push(real);
    }
  } catch {
    // baseDir exists: it was analysed
  }

  for (const report of reports) {
    const input = typeof report === "string" ? { file: report } : report;
    const file = input.file;
    const name = relativeTo(baseDir, file) ?? file;
    let data: unknown;

    try {
      data = JSON.parse((await readFile(file, "utf8")).replace(/^﻿/, ""));
    } catch (error) {
      out.warnings.push(`${name}: not a JSON report (${(error as Error).message})`);
      continue;
    }

    if (Array.isArray(data)) {
      importEslint(data as Json[], name, baseDir, roots, out);
    } else if (data && typeof data === "object" && Array.isArray((data as Json).runs)) {
      importSarif(data as Json, input, baseDir, roots, out);
    } else {
      out.warnings.push(`${name}: neither a SARIF nor an ESLint JSON report`);
    }
  }

  return out;
}
