import { copyFile, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ProjectBoundary, ReportFingerprint, SchemaValidator } from "@qualis/core";
import type { Report } from "@qualis/schema";
import { ReportFile } from "../report/report-file.js";
import { ShownPath } from "../terminal/shown-path.js";
import { EvidenceDocument, type DocumentParts } from "./evidence-document.js";
import { HtmlTemplate } from "./html-template.js";
import { PdfPrinter } from "./pdf-printer.js";

export type EvidenceOptions = DocumentParts & {
  /** Folder to write to; by default `evidence/<fingerprint>/` next to the report. */
  output?: string;
  formats: readonly ("html" | "pdf")[];
  /** HTML template to use instead of the one of Qualis. */
  template?: string;
};

/** The compliance evidence of a report: the document, and the data its fingerprint is of, in one folder. */
export class EvidencePackage {
  private static readonly TEMPLATE = fileURLToPath(new URL("../../templates/evidence.html", import.meta.url));

  /** Writes the package of a report file; returns the report and the paths written. */
  static async write(file: string, options: EvidenceOptions): Promise<{ report: Report; written: string[] }> {
    const report = EvidencePackage.read(file);
    const template = HtmlTemplate.parse(await readFile(options.template ?? EvidencePackage.TEMPLATE, "utf8"));
    const html = template.render(EvidenceDocument.data(report, options));
    const printer = options.formats.includes("pdf") ? PdfPrinter.find() : null;

    if (options.formats.includes("pdf") && printer === null) {
      throw new Error(
        "The PDF needs Chrome, Chromium or Edge, and none was found. Install one, name it with QUALIS_BROWSER, " +
          "or run again with --format html and print the page from a browser.",
      );
    }

    const folder = await EvidencePackage.folder(file, report, options.output);
    // Written beside the final files and then renamed: a link left in the folder is replaced, never followed.
    const work = await mkdtemp(path.join(folder, ".tmp-"));

    try {
      const page = path.join(work, "evidence.html");

      await copyFile(file, path.join(work, "report.json"));
      await writeFile(page, html);
      await printer?.print(page, path.join(work, "evidence.pdf"));

      const names = ["report.json", ...options.formats.map((format) => `evidence.${format}`)];

      for (const name of names) {
        await rename(path.join(work, name), path.join(folder, name));
      }

      return { report, written: names.map((name) => path.join(folder, name)) };
    } finally {
      await rm(work, { recursive: true, force: true });
    }
  }

  /** The report, when its data are valid and still those the analysis wrote. */
  private static read(file: string): Report {
    const shown = ShownPath.of(file);
    const report = ReportFile.read(file);

    if (!SchemaValidator.validate("report", report).valid) {
      throw new Error(`${shown} is not a valid Qualis report (run "qualis validate ${shown}" for details)`);
    }

    const check = ReportFingerprint.check(report);

    if (check === "missing") {
      throw new Error(`${shown} has no fingerprint: an older version of qualis wrote it. Run "qualis analyze" again`);
    }

    if (check === "mismatch") {
      throw new Error(`${shown} does not match its fingerprint: it was changed after the analysis`);
    }

    return report;
  }

  private static async folder(file: string, report: Report, output: string | undefined): Promise<string> {
    const beside = path.dirname(file);
    const name = report.fingerprint?.value.slice(0, 12) ?? "";
    const folder = output === undefined ? path.join(beside, "evidence", name) : path.resolve(output);

    // The folder of the report may come with an untrusted repository; --output is the caller's choice.
    if (output === undefined) {
      await ProjectBoundary.assertInside(beside, folder, "The evidence folder");
    }

    await mkdir(folder, { recursive: true });

    return folder;
  }
}
