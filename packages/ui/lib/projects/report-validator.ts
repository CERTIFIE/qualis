import { Ajv2020, type ValidateFunction } from "ajv/dist/2020.js";
import addFormatsModule, { type FormatsPlugin } from "ajv-formats";
import type { Report } from "@qualis/schema";
import commonSchema from "@qualis/schema/schemas/common.schema.json";
import reportSchema from "@qualis/schema/schemas/report.schema.json";

export type ReportCheck = { ok: true; report: Report } | { ok: false; errors: string[] };

/**
 * Checks every report file the server reads against the published report schema. The schemas are imported as JSON, so
 * that the build includes them.
 */
export class ReportValidator {
  private static compiled: ValidateFunction<Report> | undefined;

  /** Parses and checks the text of a report.json file. */
  static parse(text: string): ReportCheck {
    let data: unknown;

    try {
      data = JSON.parse(text);
    } catch (error) {
      return { ok: false, errors: [`Not valid JSON: ${error instanceof Error ? error.message : String(error)}`] };
    }

    const isReport = ReportValidator.validator();

    if (isReport(data)) {
      return { ok: true, report: data };
    }

    const errors = (isReport.errors ?? []).slice(0, 10);

    return { ok: false, errors: errors.map((e) => `${e.instancePath || "/"} ${e.message ?? "is invalid"}`) };
  }

  /** The validator, compiled at the first use. */
  private static validator(): ValidateFunction<Report> {
    if (!ReportValidator.compiled) {
      // ajv-formats is CommonJS; its default export shape differs between bundlers and loaders.
      const formats = addFormatsModule as FormatsPlugin & { default?: FormatsPlugin };
      const ajv = new Ajv2020({ allErrors: false, strict: false });

      (formats.default ?? formats)(ajv);
      ajv.addSchema(commonSchema);
      ReportValidator.compiled = ajv.compile<Report>(reportSchema);
    }

    return ReportValidator.compiled;
  }
}
