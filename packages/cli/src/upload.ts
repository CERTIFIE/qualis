import { readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import type { Report } from "@qualis/schema";
import { dim, red } from "./format.js";
import { findSolution } from "./solution.js";

// `qualis upload`: sends the latest analysis (or every project's, at a solution root) to a Qualis UI running in
// server mode, with a CI token an administrator created under Access. The server keeps every analysis, so the
// project's history (per branch) grows with each CI run.

export const UPLOAD_HELP = `Options for upload (finds the report like validate; on a solution root, every
project's latest report):
      --url <url>            Address of the Qualis server (default: QUALIS_URL)
                             The token is read from QUALIS_TOKEN (keep it a CI secret)
      --branch <name>        Branch of the analysis when the report has none (a
                             detached HEAD in CI); default: from the CI variables
                             (GITHUB_HEAD_REF, GITHUB_REF_NAME, CI_COMMIT_REF_NAME,
                             BUILD_SOURCEBRANCHNAME, BRANCH_NAME)
      --dry-run              Check the report and the token without saving
  -c, --config <file>        Configuration file (default: qualis.config.json in the folder)
`;

/** The branch a CI run builds, from the variables of the common CI services (pull requests: the source branch). */
export function ciBranch(env: NodeJS.ProcessEnv = process.env): string | null {
  const ref = env["GITHUB_HEAD_REF"] || env["GITHUB_REF_NAME"] || env["CI_MERGE_REQUEST_SOURCE_BRANCH_NAME"] || env["CI_COMMIT_REF_NAME"] || env["BUILD_SOURCEBRANCHNAME"] || env["BITBUCKET_BRANCH"] || env["BRANCH_NAME"] || env["GIT_BRANCH"];
  return ref ? ref.replace(/^refs\/heads\//, "").replace(/^origin\//, "") : null;
}

export interface UploadOptions {
  url: string;
  token: string;
  branch: string | null;
  dryRun: boolean;
  fetch?: typeof fetch;
}

interface UploadAnswer {
  status: string;
  key?: string;
  name?: string;
  analyses?: number;
  errors?: string[];
  message?: string;
}

/** Sends one report; returns a line to print and whether it worked. */
export async function uploadReport(file: string, options: UploadOptions): Promise<{ ok: boolean; line: string }> {
  const shown = path.relative(process.cwd(), file) || file;
  let text = readFileSync(file, "utf8").replace(/^﻿/, "");
  let report: Report;
  try {
    report = JSON.parse(text) as Report;
  } catch (error) {
    return { ok: false, line: `${shown}: not JSON (${(error as Error).message})` };
  }
  // The branch is part of the analysis: added only when the report has none, so a report is never rewritten otherwise.
  if (options.branch && report?.analysis && !report.analysis.vcs?.branch) {
    report.analysis.vcs = { ...(report.analysis.vcs ?? {}), branch: options.branch } as NonNullable<Report["analysis"]["vcs"]>;
    text = JSON.stringify(report);
  }
  const url = `${options.url.replace(/\/+$/, "")}/api/uploads${options.dryRun ? "?dryRun=1" : ""}`;
  let res: Response;
  try {
    res = await (options.fetch ?? fetch)(url, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${options.token}` }, body: text });
  } catch (error) {
    return { ok: false, line: `${shown}: ${options.url} could not be reached (${(error as Error).message})` };
  }
  const answer = (await res.json().catch(() => ({ status: `HTTP ${res.status}` }))) as UploadAnswer;
  if (res.status === 401) return { ok: false, line: `${shown}: the server refused the token (${answer.message ?? "unauthorized"}). Check QUALIS_TOKEN.` };
  if (res.status === 403) return { ok: false, line: `${shown}: ${answer.message ?? "forbidden"}` };
  if (!res.ok && answer.status !== "invalid") return { ok: false, line: `${shown}: the server answered ${res.status}${answer.message ? ` (${answer.message})` : ""}` };
  const branch = report.analysis?.vcs?.branch ? ` · ${report.analysis.vcs.branch}` : "";
  const what = `${answer.name ?? report.project?.name ?? "?"} (${answer.key ?? report.project?.key ?? "?"}${branch})`;
  switch (answer.status) {
    case "creates":
      return { ok: true, line: `${shown}: ${options.dryRun ? "would create" : "created"} project ${what}` };
    case "adds":
      return { ok: true, line: `${shown}: ${options.dryRun ? "would add" : "added"} to ${what}${answer.analyses ? `, ${answer.analyses} analyses` : ""}` };
    case "duplicate":
      return { ok: true, line: `${shown}: already on the server, ${what}` };
    case "invalid":
      return { ok: false, line: `${shown}: invalid report\n  ${(answer.errors ?? []).join("\n  ")}` };
    default:
      return { ok: false, line: `${shown}: unexpected answer ${JSON.stringify(answer).slice(0, 200)}` };
  }
}

/** `qualis upload [path]`: exit 0 when every report was sent (or was already there), 2 otherwise. */
export async function runUpload(args: string[], findReport: (target: string, config?: string) => string, env: NodeJS.ProcessEnv = process.env): Promise<number> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      url: { type: "string" },
      token: { type: "string" },
      branch: { type: "string" },
      "dry-run": { type: "boolean" },
      config: { type: "string", short: "c" },
    },
  });
  if (positionals.length > 1) throw new Error("Usage: qualis upload [report.json | folder] --url <server>");
  const url = values.url ?? env["QUALIS_URL"];
  if (!url) throw new Error("No server: pass --url https://qualis.example.com or set QUALIS_URL.");
  if (!/^https?:\/\//.test(url)) throw new Error(`--url must be an http(s) address, not "${url}".`);
  if (url.startsWith("http://") && !/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])[:/]?/.test(url)) {
    process.stderr.write(red("warning: the token is sent without encryption (http): use https") + "\n");
  }
  const token = values.token ?? env["QUALIS_TOKEN"];
  if (!token) throw new Error("No token: set QUALIS_TOKEN to a token an administrator created under Access on the server.");
  const target = positionals[0] ?? ".";
  const solution = findSolution(target, values.config);
  const files = solution ? solution.members.map((m) => m.report) : [findReport(target, values.config)];
  const options: UploadOptions = { url, token, branch: values.branch ?? ciBranch(env), dryRun: Boolean(values["dry-run"]) };
  let ok = true;
  for (const file of files) {
    const result = await uploadReport(file, options);
    ok &&= result.ok;
    (result.ok ? process.stdout : process.stderr).write(result.line + "\n");
  }
  if (options.dryRun) process.stdout.write(dim("Dry run: nothing was saved.") + "\n");
  return ok ? 0 : 2;
}
