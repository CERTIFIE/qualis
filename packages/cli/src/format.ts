import type { QualityGateConditionResult, Rating, Report } from "@qualis/schema";

const useColor = process.stdout.isTTY && !process.env["NO_COLOR"];
const paint = (code: number) => (s: string) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);

export const bold = paint(1);
export const dim = paint(2);
export const red = paint(31);
export const green = paint(32);
export const yellow = paint(33);

/**
 * Text from the analysed project or from the network (file names, configuration values, messages, advisory text)
 * made safe for a terminal: control characters (ESC, CR, backspace…), C1 controls and bidirectional overrides are
 * shown as escapes, so that such text cannot move the cursor, erase a line or reorder what the person reads.
 * Line feeds and tabs are kept unless `singleLine`.
 */
export function safeText(text: string, singleLine = false): string {
  const pattern = singleLine ? /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g : /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

  return text.replace(pattern, (c) => {
    const code = c.charCodeAt(0);

    return code <= 0xff ? `\\x${code.toString(16).padStart(2, "0")}` : `\\u${code.toString(16).padStart(4, "0")}`;
  });
}

const ratingColor: Record<Rating, (s: string) => string> = { A: green, B: green, C: yellow, D: red, E: red };
const rating = (r: Rating) => ratingColor[r](bold(r));

const pct = (v: number | null | undefined) => (v === null || v === undefined ? "–" : `${v.toFixed(1)}%`);

function duration(minutes: number): string {
  if (minutes < 60) {
    return `${Math.round(minutes)}min`;
  }

  const hours = minutes / 60;

  if (hours < 8) {
    return `${hours.toFixed(1)}h`;
  }

  return `${(hours / 8).toFixed(1)}d`;
}

const OPERATOR: Record<string, string> = { gt: ">", lt: "<" };

function condition(c: QualityGateConditionResult): string {
  const mark = c.status === "failed" ? red("✗") : c.status === "passed" ? green("✓") : dim("–");
  const actual = c.actual === null ? "no data" : typeof c.actual === "number" ? String(Math.round(c.actual * 10) / 10) : c.actual;
  const scope = c.scope === "new" ? "new code" : "overall";
  const line = `  ${mark} ${c.metric} (${scope}) = ${actual}  ${dim(`fails when ${OPERATOR[c.operator]} ${c.threshold}`)}`;

  if (!c.reason) {
    return line;
  }

  const label = c.actual === null ? "no data" : "incomplete data";
  const why = c.onNoData === "fail" ? red(`${label}: ${c.reason}`) : c.onNoData === "warn" ? yellow(`${c.actual === null ? "not evaluated" : "incomplete data, not failed"}: ${c.reason}`) : dim(c.reason);

  return `${line}\n      ${why}`;
}

/** Human-readable summary of a report for the terminal. */
export function summary(report: Report, written: string[]): string {
  const m = report.measures.overall;
  const n = report.measures.newCode;
  const out: string[] = [];
  const gate = report.qualityGate.status === "passed" ? green(bold("PASSED")) : red(bold("FAILED"));

  out.push("");
  const testCode = m.testCode && m.testCode.files > 0 ? ` (+ ${m.testCode.files} test files, ${m.testCode.ncloc} lines)` : "";

  out.push(`${bold(safeText(report.project.name, true))}  ${dim(`${m.files} files, ${m.ncloc} lines of code${testCode}, ${report.analysis.durationMs} ms`)}`);
  out.push("");
  out.push(`Quality gate "${report.qualityGate.name}": ${gate}`);

  for (const c of report.qualityGate.conditions) {
    out.push(condition(c));
  }

  const unchecked = report.qualityGate.conditions.filter((c) => c.reason !== undefined && c.onNoData === "warn").length;

  if (unchecked > 0) {
    out.push(yellow(`  ${unchecked} condition(s) not evaluated for lack of data: the gate cannot fail on them.`) + dim(" Use --strict or qualityGate.onNoData: \"fail\" in CI."));
  }

  out.push("");
  out.push(bold("Overall code"));
  const notChecked = m.uncheckedDependencies ? yellow(` (${m.uncheckedDependencies} dependencies not checked: the rating covers what was checked)`) : "";

  out.push(`  Security        ${rating(m.ratings.security)}${notChecked}  ${m.issues.vulnerabilities} vulnerabilities${m.issues.securityHotspots ? dim(`, ${m.issues.securityHotspots} security hotspots to review`) : ""}`);
  out.push(`  Reliability     ${rating(m.ratings.reliability)}  ${m.issues.bugs} bugs`);
  out.push(`  Maintainability ${rating(m.ratings.maintainability)}  ${m.issues.codeSmells} code smells, debt ${duration(m.technicalDebtMinutes)} (${m.debtRatio}%)`);
  out.push(`  Coverage        ${pct(m.coverage?.coverage)}${m.coverage ? dim(`  lines ${pct(m.coverage.lineCoverage)}, branches ${pct(m.coverage.branchCoverage)}`) : dim("  no coverage report")}`);
  out.push(`  Duplications   ${pct(m.duplication.duplicatedLinesDensity).padStart(6)}  ${dim(`${m.duplication.duplicatedBlocks} blocks, ${m.duplication.duplicatedLines} lines`)}`);
  const deps = report.dependencies;

  if (deps) {
    const open = deps.vulnerabilities.filter((v) => !v.ignored);
    const packages = new Set(open.map((v) => `${v.package}@${v.version}`)).size;
    const mark = (st: string) => (st === "ok" ? green("✓") : st === "disabled" ? dim("–") : st === "partial" ? yellow("!") : red("✗"));
    const sources = deps.sources.map((s) => `${s.id === "osv" ? "OSV" : s.id === "github" ? "GitHub" : "NVD"} ${s.total === 0 ? dim("–") : mark(s.status)}`).join(" ");
    const searched = deps.sources.filter((s) => s.id !== "nvd" && s.status !== "disabled");
    const notChecked = deps.packages > 0 && (searched.length === 0 || searched.every((s) => s.status === "failed"));
    const incomplete = searched.some((s) => s.status !== "ok");
    const found = notChecked
      ? red("not checked: no advisory source answered")
      : open.length === 0
        ? incomplete
          ? yellow("no known vulnerabilities in what could be checked")
          : green("no known vulnerabilities")
        : red(`${open.length} known vulnerabilities in ${packages} package(s)`) + (incomplete ? yellow(" (incomplete)") : "");

    out.push(`  Dependencies    ${found}${dim(`  ${deps.packages} packages; `)}${sources}`);

    for (const s of deps.sources.filter((s) => s.status === "partial" || s.status === "failed")) {
      out.push(yellow(`    ${s.name}: ${s.status === "failed" ? "nothing checked" : `${s.checked}/${s.total} checked`}${s.message ? ` – ${safeText(s.message, true)}` : ""}`));
    }
  }

  const missing = report.analysis.missingData;

  if (m.tests) {
    out.push(`  Tests           ${m.tests.passed}/${m.tests.total - m.tests.skipped} passed${m.tests.failed + m.tests.errors > 0 ? red(`, ${m.tests.failed + m.tests.errors} failing`) : ""}${m.tests.skipped ? dim(`, ${m.tests.skipped} skipped`) : ""}`);
  } else {
    out.push(`  Tests           ${dim("no data")}${missing?.tests ? dim(`  ${missing.tests.message}`) : ""}`);
  }

  // One command writes both reports when the runner can: show it once.
  const both = missing?.tests?.runner && missing.coverage?.runner && missing.tests.reason === missing.coverage.reason;
  const fixes = both ? [["Tests and coverage", missing.coverage!.fix]] : [["Tests", missing?.tests?.fix], ["Coverage", missing?.coverage?.fix]];

  for (const [what, fix] of fixes) {
    if (fix) {
      out.push(yellow(`    ${what}: ${fix}`));
    }
  }

  out.push("");
  out.push(bold("Complexity"));
  const fs = m.functionStats;

  out.push(`  Cyclomatic      ${m.complexity} total, ${fs.averageComplexity} avg/function, max ${fs.maxComplexity}`);
  out.push(`  Cognitive       ${m.cognitiveComplexity} total, ${fs.averageCognitiveComplexity} avg/function, max ${fs.maxCognitiveComplexity}`);
  out.push(`  Functions       ${fs.count}  ${dim(`low ${fs.complexityDistribution.low} · moderate ${fs.complexityDistribution.moderate} · high ${fs.complexityDistribution.high} · very high ${fs.complexityDistribution.veryHigh}`)}`);

  if (fs.averageMaintainabilityIndex !== null) {
    out.push(`  Maint. index    ${fs.averageMaintainabilityIndex} avg, min ${fs.minMaintainabilityIndex}`);
  }

  if (m.hotspots.complexity.length > 0) {
    out.push(dim("  Most complex functions:"));

    for (const h of m.hotspots.complexity.slice(0, 5)) {
      out.push(dim(`    ${String(h.value).padStart(3)}  ${safeText(h.name, true)}  ${safeText(h.path, true)}:${h.startLine}`));
    }
  }

  if (n) {
    out.push("");
    out.push(bold(`New code`) + dim(` since ${report.analysis.newCode?.reference} (${n.lines} changed lines)`));
    out.push(`  Security ${rating(n.ratings.security)}  Reliability ${rating(n.ratings.reliability)}  Maintainability ${rating(n.ratings.maintainability)}  Coverage ${pct(n.coverage?.coverage)}  Duplications ${pct(n.duplicatedLinesDensity)}  Issues ${n.issues.total}`);
  }

  const errors = report.diagnostics.filter((d) => d.level === "error");
  const warnings = report.diagnostics.filter((d) => d.level === "warning");

  if (errors.length || warnings.length) {
    out.push("");

    if (errors.length) {
      out.push(red(`${errors.length} analysis error(s):`));

      for (const line of grouped(errors).slice(0, MAX_LISTED)) {
        out.push(red(`  ${line}`));
      }

      if (grouped(errors).length > MAX_LISTED) {
        out.push(dim(`  … see diagnostics in the report`));
      }
    }

    const others = warnings.filter((d) => d.source !== "security");

    if (others.length) {
      out.push(yellow(`${warnings.length} warning(s):`));

      for (const line of grouped(others).slice(0, MAX_LISTED)) {
        out.push(yellow(`  ${line}`));
      }

      if (grouped(others).length > MAX_LISTED) {
        out.push(dim(`  … ${grouped(others).length - MAX_LISTED} more in the diagnostics of the report`));
      }
    }

    const security = warnings.length - others.length;

    if (security) {
      out.push(yellow(`${security} security warning(s)`) + dim(" – listed above"));
    }
  }

  if (written.length) {
    out.push("");

    for (const file of written) {
      out.push(dim(`Report: ${file}`));
    }
  }

  out.push("");

  return out.join("\n");
}

/** How many distinct errors and warnings the summary lists before pointing to the report. */
const MAX_LISTED = 12;

/**
 * Diagnostics as lines, the same message once with a count (and its first files): a warning repeated for 20 files
 * must not hide the one that matters.
 */
function grouped(diagnostics: Report["diagnostics"]): string[] {
  const byMessage = new Map<string, { source: string; paths: string[]; count: number }>();

  for (const d of diagnostics) {
    const key = `${d.source}\0${d.message}`;
    const entry = byMessage.get(key) ?? { source: d.source, paths: [], count: 0 };

    entry.count++;

    if (d.path) {
      entry.paths.push(d.path);
    }

    byMessage.set(key, entry);
  }

  return [...byMessage].map(([key, e]) => {
    const message = safeText(key.slice(key.indexOf("\0") + 1).split("\n")[0]!, true);
    const where = e.paths.length === 0 ? "" : e.paths.length === 1 ? `${safeText(e.paths[0]!, true)}: ` : `${e.count}× (${e.paths.slice(0, 3).map((p) => safeText(p, true)).join(", ")}${e.paths.length > 3 ? ", …" : ""}): `;

    return `${e.source}: ${where}${message}${e.count > 1 && e.paths.length === 0 ? ` (${e.count}×)` : ""}`;
  });
}

/**
 * What `--quiet` still prints on stderr: analysis errors (files not analysed) and the gate conditions without data,
 * so that a quiet pipeline never passes without saying what it could not measure.
 */
export function quietNotices(report: Report, project = ""): string {
  const where = project ? `${project}: ` : "";
  const lines: string[] = [];

  for (const line of grouped(report.diagnostics.filter((d) => d.level === "error"))) {
    lines.push(red(`error: ${where}${line}`));
  }

  for (const c of report.qualityGate.conditions) {
    if (c.reason === undefined || c.onNoData === "ignore") {
      continue;
    }

    const verdict = c.onNoData === "fail" ? "fails the gate" : "not evaluated";

    lines.push(yellow(`quality gate: ${where}${c.metric} (${c.scope === "new" ? "new code" : "overall"}) ${verdict}: ${safeText(c.reason, true)}`));
  }

  return lines.length > 0 ? lines.join("\n") + "\n" : "";
}

/** One line per issue, compiler style. */
export function issueLines(report: Report): string {
  return report.issues
    .map((i) => `${safeText(i.path, true)}:${i.range.startLine}:${i.range.startColumn}  ${i.severity.padEnd(8)} ${safeText(i.message, true)}  ${dim(i.ruleId)}`)
    .join("\n");
}

/** GitHub Actions annotation message: `%`, CR and LF escaped, other control characters made visible. */
const annotation = (s: string) => safeText(s).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
/** GitHub Actions annotation property value (`file=…`): `,` and `:` also escaped, so a file name cannot add properties. */
const annotationProperty = (s: string) => annotation(s).replace(/,/g, "%2C").replace(/:/g, "%3A");

/**
 * Security warnings about the analysed project (links that leave it, its own code that was not run, a plugin copy
 * that was ignored), one per line, for stderr: they are shown even with --quiet, and as annotations on GitHub
 * Actions, so that nobody misses them in a pipeline. `project` prefixes them in a solution.
 */
export function securityWarnings(report: Report, project = ""): string {
  const found = report.diagnostics.filter((d) => d.source === "security");

  if (found.length === 0) {
    return "";
  }

  const where = project ? `${project}: ` : "";
  const lines = found.map((d) => yellow(safeText(`security: ${where}${d.path ? `${d.path}: ` : ""}${d.message}`)));

  if (process.env["GITHUB_ACTIONS"] === "true") {
    for (const d of found) {
      lines.push(`::warning title=Qualis security${d.path ? `,file=${annotationProperty(project ? `${project}/${d.path}` : d.path)}` : ""}::${annotation(where + d.message)}`);
    }
  }

  return lines.join("\n") + "\n";
}

/** An error for stderr, also as an annotation on GitHub Actions. */
export function errorLine(message: string): string {
  const gh = process.env["GITHUB_ACTIONS"] === "true" ? `::error title=Qualis::${annotation(message)}\n` : "";

  return red(`error: ${safeText(message)}`) + "\n" + gh;
}
