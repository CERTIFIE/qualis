import { readFile } from "node:fs/promises";
import { stripBom } from "@qualis/plugin-api";
import { PosixPaths } from "../posix-paths.js";
import { EslintReport } from "./eslint-report.js";
import type { ExternalImport } from "./external-import.js";
import type { ExternalReportInput } from "./external-report-input.js";
import { JsonNode } from "./json-node.js";
import { ReportLocations } from "./report-locations.js";
import { SarifReport } from "./sarif-report.js";

/** Reads the reports of other tools: SARIF (2.1.0 and 1.0) and ESLint JSON, recognised by their content. */
export class ExternalReports {
  /** The issues and rules of the reports; a report that cannot be read is a warning. */
  static async read(reports: ReadonlyArray<string | ExternalReportInput>, baseDir: string): Promise<ExternalImport> {
    const out: ExternalImport = { findings: [], rules: new Map(), outside: 0, otherProject: 0, warnings: [] };
    const locations = new ReportLocations(baseDir);

    for (const report of reports) {
      const input = typeof report === "string" ? { file: report } : report;
      const name = PosixPaths.relativeTo(baseDir, input.file) ?? input.file;
      let data: JsonNode;

      try {
        data = new JsonNode(JSON.parse(stripBom(await readFile(input.file, "utf8"))));
      } catch (error) {
        out.warnings.push(`${name}: not a JSON report (${(error as Error).message})`);
        continue;
      }

      if (data.isArray) {
        EslintReport.read(data.items(), name, locations, out);
      } else if (data.get("runs").isArray) {
        SarifReport.read(data, input, locations, out);
      } else {
        out.warnings.push(`${name}: neither a SARIF nor an ESLint JSON report`);
      }
    }

    return out;
  }
}
