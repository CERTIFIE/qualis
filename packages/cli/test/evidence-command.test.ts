import { chmodSync, existsSync, readdirSync, readFileSync, symlinkSync } from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReportFingerprint } from "@qualis/core";
import type { Report } from "@qualis/schema";
import { EXIT, removeTempDirs, run, tempDir, write } from "./cli-test-kit.js";
import { report } from "./report-kit.js";

afterAll(removeTempDirs);
afterEach(() => vi.unstubAllEnvs());

let root = "";

beforeEach(() => {
  root = tempDir();
});

/** Saves a report as `analyze` does; returns its fingerprint. */
function save(change: (r: Report) => void = () => undefined, dir = root): string {
  const r = report();

  change(r);

  const signed = ReportFingerprint.add(r);

  write(dir, ".qualis/report.json", signed);

  return signed.fingerprint?.value ?? "";
}

const evidence = (fingerprint: string, name = "") =>
  path.join(root, ".qualis/evidence", fingerprint.slice(0, 12), name);
const html = (...args: string[]) => run(["evidence", root, "--format", "html", ...args]);

/** A program that stands for the browser: it writes the PDF, or fails. */
function browser(script: string): void {
  const file = write(tempDir(), "browser", `#!/bin/sh\n${script}\n`);

  chmodSync(file, 0o755);
  vi.stubEnv("QUALIS_BROWSER", file);
}

function expectError({ code, err }: { code: number; err: string }, message: string): void {
  expect(err).toContain(message);
  expect(code).toBe(EXIT.error);
}

/** Makes a folder a solution whose projects are these. */
function solution(dir: string, projects: string[]): void {
  const members = projects.map((name) => ({ path: name, key: name, name }));

  write(dir, ".qualis/solution.json", { schemaVersion: "1.0.0", name: "Shop", members });
}

describe("qualis evidence", () => {
  it("writes the document with the fingerprint and an exact copy of the data", async () => {
    const fingerprint = save();
    const { code, out } = await html();
    const page = readFileSync(evidence(fingerprint, "evidence.html"), "utf8");

    expect(code).toBe(EXIT.ok);
    expect(out).toContain(fingerprint);
    expect(page).toContain(fingerprint);
    expect(page).toContain("This is not a certificate of conformity.");
    expect(page).toContain("NIS2 Directive");
    expect(page).toContain("No package was checked");

    expect(readFileSync(evidence(fingerprint, "report.json"))).toEqual(
      readFileSync(path.join(root, ".qualis/report.json")),
    );

    expect(readdirSync(evidence(fingerprint)).sort()).toEqual(["evidence.html", "report.json"]);
    expect((await run(["validate", evidence(fingerprint), "--fingerprint", fingerprint])).code).toBe(EXIT.ok);
  });

  it("shows text of the project as text", async () => {
    const fingerprint = save((r) => {
      r.project.name = '<img src=x onerror="alert(1)">';
    });

    await html();
    expect(readFileSync(evidence(fingerprint, "evidence.html"), "utf8")).not.toContain("<img");
  });

  it("refuses data changed after the analysis, and a report without a fingerprint", async () => {
    save();

    write(
      root,
      ".qualis/report.json",
      readFileSync(path.join(root, ".qualis/report.json"), "utf8").replace("Shop", "X"),
    );

    expectError(await html(), "changed after the analysis");

    write(root, ".qualis/report.json", report());
    expectError(await html(), "has no fingerprint");

    write(root, ".qualis/report.json", { schemaVersion: "1.0.0" });
    expectError(await html(), "not a valid Qualis report");
    expect(existsSync(path.join(root, ".qualis/evidence"))).toBe(false);
  });

  it("says when the data are not those of a commit", async () => {
    const none = save();

    expect((await html()).err).toContain("not tied to a git commit");
    expect(readFileSync(evidence(none, "evidence.html"), "utf8")).toContain("does not say which version of the code");

    const dirty = save((r) => {
      r.analysis.vcs = { type: "git", revision: "abc", branch: "main", dirty: true };
    });

    expect((await html()).err).toContain("uncommitted changes");
    expect(readFileSync(evidence(dirty, "evidence.html"), "utf8")).toContain("changes that were not committed");
  });

  it("adds every issue with --issues", async () => {
    const fingerprint = save();

    await html();
    expect(readFileSync(evidence(fingerprint, "evidence.html"), "utf8")).not.toContain("Annex: all");
    await html("--issues");
    expect(readFileSync(evidence(fingerprint, "evidence.html"), "utf8")).toContain("Annex: all the issues (0)");
  });

  it("uses another template and another folder", async () => {
    const fingerprint = save();
    const template = write(root, "mine.html", "{{project.name}} {{fingerprint.value}}");
    const output = path.join(root, "out");

    expect((await html("--template", template, "--output", output)).code).toBe(EXIT.ok);
    expect(readFileSync(path.join(output, "evidence.html"), "utf8")).toBe(`Shop ${fingerprint}`);
  });

  it("does not follow links of the project out of the report's folder", async () => {
    const outside = tempDir();

    save();
    symlinkSync(outside, path.join(root, ".qualis/evidence"));
    expect((await html()).code).toBe(EXIT.error);
    expect(readdirSync(outside)).toEqual([]);
  });

  it("refuses an unknown format and too many paths", async () => {
    save();
    expect((await run(["evidence", root, "-f", "docx"])).err).toContain('Unknown format "docx"');
    expect((await run(["evidence", root, root])).err).toContain("Usage");
  });

  it("writes one document per project on a solution, and goes on after one that fails", async () => {
    solution(root, ["a", "missing", "b"]);
    write(root, "a/.qualis/report.json", report());

    const fingerprint = save(undefined, path.join(root, "b"));
    const { code, err } = await html();

    expect(err).toContain("has no fingerprint");
    expect(err).toContain("no report: analyse it");
    expect(code).toBe(EXIT.error);
    expect(existsSync(path.join(root, "b/.qualis/evidence", fingerprint.slice(0, 12), "evidence.html"))).toBe(true);
    expect((await html("-o", "x")).err).toContain("--output is for one project");
  });
});

describe("the rebuilding cost of qualis evidence", () => {
  it("adds the rebuilding cost only when asked, at 500 dollars a day or at another rate", async () => {
    const fingerprint = save((r) => {
      r.measures.overall.ncloc = 100_000;
      r.measures.overall.statements = 40_000;

      r.analysis.vcs = {
        type: "git",
        revision: "abc",
        branch: "main",
        dirty: false,
        history: { commits: 30, authors: 2, authorDays: 12, firstDay: "2026-01-02", lastDay: "2026-03-04" },
      };
    });
    const page = () => readFileSync(evidence(fingerprint, "evidence.html"), "utf8");

    await html();
    expect(page()).not.toContain("Estimated rebuilding cost");
    await html("--estimate");
    expect(page()).toContain("At $500 a day");
    expect(page()).toContain("30 commits by 2 authors, 2026-01-02 to 2026-03-04");
    expect(page()).toContain("$6,000");
    expect(page()).toContain("It is not the market value");
    await html("--day-rate", "1000");
    expect(page()).toContain("$12,000");
    expectError(await html("--day-rate", "0"), "is not an amount in dollars");
    expectError(await html("--day-rate", "-1e9"), "--day-rate");
  });

  it("says when there is no code to estimate and no history to compare", async () => {
    const fingerprint = save((r) => {
      r.measures.overall.ncloc = 0;
    });

    await html("--estimate");
    const page = readFileSync(evidence(fingerprint, "evidence.html"), "utf8");

    expect(page).toContain("there is nothing to estimate");
    expect(page).toContain("The git history is not available");
  });
});

describe.skipIf(process.platform === "win32")("the PDF of qualis evidence", () => {
  it("is printed by the browser", async () => {
    const fingerprint = save();

    browser('for a in "$@"; do case "$a" in --print-to-pdf=*) echo PDF > "${a#--print-to-pdf=}";; esac; done');
    expect((await run(["evidence", root])).code).toBe(EXIT.ok);
    expect(readdirSync(evidence(fingerprint)).sort()).toEqual(["evidence.html", "evidence.pdf", "report.json"]);
  });

  it.each([
    ["exit 3", "could not print the PDF"],
    ["exit 0", "did not write the PDF"],
  ])("fails without leaving files when the browser does: %s", async (script, message) => {
    const fingerprint = save();

    browser(script);
    expectError(await run(["evidence", root]), message);
    expect(readdirSync(evidence(fingerprint))).toEqual([]);
  });

  it("says what to do when there is no browser", async () => {
    save();
    vi.stubEnv("QUALIS_BROWSER", "/nowhere/chrome");
    expect((await run(["evidence", root])).err).toContain("QUALIS_BROWSER: no such file");
  });
});

describe("qualis validate and the fingerprint", () => {
  const validate = (...args: string[]) => run(["validate", root, ...args]);

  it("prints it, and compares it with the one of the document", async () => {
    const fingerprint = save();

    expect((await validate()).out).toContain(fingerprint);
    expect((await validate("--fingerprint", fingerprint.toUpperCase())).out).toContain("as expected");
    expectError(await validate("--fingerprint", "0".repeat(64)), "these are not the data");
  });

  it("refuses a report that was changed, alone or in a solution", async () => {
    const changed = { ...ReportFingerprint.add(report()), project: { key: "shop", name: "Other" } };

    write(root, ".qualis/report.json", changed);
    expectError(await validate(), "was changed");

    const dir = tempDir();

    solution(dir, ["a"]);
    write(dir, "a/.qualis/report.json", changed);
    expectError(await run(["validate", dir]), "was changed");
    expect((await run(["validate", dir, "--fingerprint", "0"])).err).toContain("--fingerprint is for one report");
  });
});
