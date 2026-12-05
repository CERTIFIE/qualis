// Summary of a solution run printed on the terminal.
import type { Rating, Report } from "@qualis/schema";
import { bold, dim, green, issueLines, red, yellow } from "./format.js";

const RATING_COLOR: Record<Rating, (s: string) => string> = { A: green, B: green, C: yellow, D: red, E: red };

const ORDER: Rating[] = ["A", "B", "C", "D", "E"];

/** Issue lines of a member, with paths from the solution root. */
export const memberIssueLines = (memberPath: string, report: Report) =>
  issueLines({ ...report, issues: report.issues.map((i) => ({ ...i, path: `${memberPath}/${i.path}` })) });

export interface MemberResult {
  path: string;
  name: string;
  report: Report | null;
  written: string[];
  error?: string;
}

/** The solution summary after its analysis: one line per member, worst ratings and weighted coverage. */
export function solutionSummary(name: string, results: MemberResult[]): string {
  const analysed = results.filter((r): r is MemberResult & { report: Report } => r.report !== null);
  const failing = analysed.filter((r) => r.report.qualityGate.status === "failed");
  const errors = results.filter((r) => r.report === null);
  const out: string[] = [""];
  const gates = failing.length
    ? red(`${failing.length} of ${analysed.length} quality gates failing: ${failing.map((r) => r.report.project.name).join(", ")}`)
    : green(`all ${analysed.length} quality gates passed`);

  out.push(`${bold(name)}  ${dim(`${results.length} projects ·`)} ${gates}${errors.length ? red(` · ${errors.length} not analysed`) : ""}`);

  if (analysed.length) {
    const worst = (k: "reliability" | "security" | "maintainability") =>
      analysed.map((r) => r.report.measures.overall.ratings[k]).reduce((w, r) => (ORDER.indexOf(r) > ORDER.indexOf(w) ? r : w), "A" as Rating);
    let toCover = 0;
    let covered = 0;
    let withCoverage = 0;

    for (const r of analysed) {
      const c = r.report.measures.overall.coverage;

      if (c) {
        withCoverage++;
        toCover += c.linesToCover + c.conditionsToCover;
        covered += c.coveredLines + c.coveredConditions;
      }
    }

    const coverage =
      toCover > 0
        ? `${((covered / toCover) * 100).toFixed(1)}% ${dim(withCoverage === analysed.length ? "(weighted)" : `(weighted, ${withCoverage} of ${analysed.length} projects with coverage)`)}`
        : dim("no coverage report");

    out.push(`  Reliability ${worst("reliability")} · Security ${worst("security")} · Maintainability ${worst("maintainability")} ${dim("(worst of the projects)")} · Coverage ${coverage}`);
  }

  out.push("");
  const width = Math.max(7, ...results.map((r) => (r.report?.project.name ?? r.name).length));

  out.push(dim(`  ${"Project".padEnd(width)}  Gate  Rel Sec Mnt  Coverage  Issues  Report`));

  for (const r of results) {
    if (!r.report) {
      out.push(`  ${r.name.padEnd(width)}  ${red("error")} ${dim(r.error ?? "")}`);
      continue;
    }

    const m = r.report.measures.overall;
    const gate = r.report.qualityGate.status === "passed" ? green("✓   ") : red("✗   ");
    const rating = (x: Rating) => RATING_COLOR[x](x);
    const cov = m.coverage?.coverage == null ? "–" : `${m.coverage.coverage.toFixed(1)}%`;
    const report = r.written.find((w) => w.endsWith(".json")) ?? r.written[0] ?? "";

    out.push(
      `  ${r.report.project.name.padEnd(width)}  ${gate}  ${rating(m.ratings.reliability)}   ${rating(m.ratings.security)}   ${rating(m.ratings.maintainability)}  ${cov.padStart(8)}  ${String(m.issues.total).padStart(6)}  ${dim(report)}`,
    );
  }

  out.push("");

  return out.join("\n");
}
