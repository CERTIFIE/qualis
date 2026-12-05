// qualis result
import { readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import type { Report } from "@qualis/schema";
import { dim, issueLines, summary } from "../format.js";
import { findSolution, solutionResult } from "../solution.js";
import { EXIT } from "../common.js";
import { findReport } from "./validate.js";

export function runResult(args: string[]): number {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      config: { type: "string", short: "c" },
      issues: { type: "boolean" },
      json: { type: "boolean" },
      "no-fail": { type: "boolean" },
    },
  });

  if (positionals.length > 1) {
    throw new Error("Usage: qualis result [report.json | folder]");
  }

  const solution = findSolution(positionals[0] ?? ".", values.config);

  if (solution) {
    return solutionResult(solution, { issues: Boolean(values.issues), json: Boolean(values.json), noFail: Boolean(values["no-fail"]) });
  }

  const file = findReport(positionals[0] ?? ".", values.config);
  const shown = path.relative(process.cwd(), file) || file;
  const report = JSON.parse(readFileSync(file, "utf8")) as Report;

  if (!report || typeof report !== "object" || !report.qualityGate || !report.measures) {
    throw new Error(`${shown} is not a Qualis report (run "qualis validate ${shown}" for details)`);
  }

  const exit = report.qualityGate.status === "failed" && !values["no-fail"] ? EXIT.gateFailed : EXIT.ok;

  if (values.json) {
    const { project, analysis, qualityGate, measures } = report;

    process.stdout.write(JSON.stringify({ report: shown, project, analysis, qualityGate, measures }, null, 2) + "\n");

    return exit;
  }

  if (values.issues && report.issues.length) {
    process.stdout.write(issueLines(report) + "\n");
  }

  const vcs = report.analysis.vcs;
  const where = vcs ? ` · ${[vcs.branch, vcs.revision?.slice(0, 7)].filter(Boolean).join(" ")}${vcs.dirty ? " (uncommitted changes)" : ""}` : "";

  process.stdout.write(`\n${dim(`Analysis of ${new Date(report.analysis.finishedAt).toLocaleString()}${where}`)}\n`);
  process.stdout.write(summary(report, [shown]));

  return exit;
}
