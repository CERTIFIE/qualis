import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { EXIT, findReport, main } from "../src/cli.js";

const root = mkdtempSync(path.join(tmpdir(), "qualis-cli-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));
writeFileSync(path.join(root, "index.js"), "export const run = (code) => eval(code);\n");
writeFileSync(
  path.join(root, "qualis.config.json"),
  JSON.stringify({ qualityGate: { conditions: [{ metric: "vulnerabilities", operator: "gt", threshold: 0 }] }, newCode: { reference: null } }),
);

const quiet = () => {
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  vi.spyOn(process.stderr, "write").mockImplementation(() => true);
};

describe("qualis CLI", () => {
  it("exits with 1 when the quality gate fails and writes the report", async () => {
    quiet();
    expect(await main(["analyze", root, "-q"])).toBe(EXIT.gateFailed);
    const report = JSON.parse(readFileSync(path.join(root, ".qualis/report.json"), "utf8"));
    expect(report.qualityGate.status).toBe("failed");
    vi.restoreAllMocks();
  }, 60_000);

  it("exits with 0 with --no-fail", async () => {
    quiet();
    expect(await main(["analyze", root, "-q", "--no-fail", "-f", "sarif"])).toBe(EXIT.ok);
    vi.restoreAllMocks();
  }, 60_000);

  it("validates reports", async () => {
    quiet();
    expect(await main(["validate", path.join(root, ".qualis/report.json")])).toBe(EXIT.ok);
    writeFileSync(path.join(root, "bad.json"), JSON.stringify({ schemaVersion: "1.0.0" }));
    expect(await main(["validate", path.join(root, "bad.json")])).toBe(EXIT.error);
    vi.restoreAllMocks();
  });

  it("validates the report of a folder or of the current folder", async () => {
    quiet();
    const cwd = process.cwd();
    try {
      // .qualis/report.json written by analyze
      expect(findReport(root)).toBe(path.join(root, ".qualis/report.json"));
      expect(await main(["validate", root])).toBe(EXIT.ok);
      process.chdir(root);
      expect(await main(["validate"])).toBe(EXIT.ok);
      // report.json in the folder itself wins over .qualis
      const own = mkdtempSync(path.join(tmpdir(), "qualis-validate-"));
      mkdirSync(path.join(own, ".qualis"));
      copyFileSync(path.join(root, ".qualis/report.json"), path.join(own, "report.json"));
      writeFileSync(path.join(own, ".qualis/report.json"), "{}");
      expect(findReport(own)).toBe(path.join(own, "report.json"));
      expect(await main(["validate", own])).toBe(EXIT.ok);
      rmSync(own, { recursive: true, force: true });
    } finally {
      process.chdir(cwd);
      vi.restoreAllMocks();
    }
  });

  it("looks in output.dir of the folder's configuration", async () => {
    quiet();
    const dir = mkdtempSync(path.join(tmpdir(), "qualis-validate-"));
    try {
      writeFileSync(path.join(dir, "qualis.config.json"), JSON.stringify({ output: { dir: "out/qualis" } }));
      mkdirSync(path.join(dir, "out/qualis"), { recursive: true });
      copyFileSync(path.join(root, ".qualis/report.json"), path.join(dir, "out/qualis/report.json"));
      expect(findReport(dir)).toBe(path.join(dir, "out/qualis/report.json"));
      expect(await main(["validate", dir])).toBe(EXIT.ok);
    } finally {
      rmSync(dir, { recursive: true, force: true });
      vi.restoreAllMocks();
    }
  });

  it("explains when no report is found", async () => {
    quiet();
    const dir = mkdtempSync(path.join(tmpdir(), "qualis-validate-"));
    try {
      expect(() => findReport(dir)).toThrow(/No report\.json found .*report\.json.*\.qualis/);
      expect(() => findReport(path.join(dir, "missing.json"))).toThrow(/No such file or folder/);
      expect(await main(["validate", dir])).toBe(EXIT.error);
    } finally {
      rmSync(dir, { recursive: true, force: true });
      vi.restoreAllMocks();
    }
  });

  it("prints the result of the latest analysis", async () => {
    const out: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => (out.push(String(chunk)), true));
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    const cwd = process.cwd();
    try {
      expect(await main(["result", root])).toBe(EXIT.gateFailed);
      expect(out.join("")).toMatch(/Quality gate "[^"]+": .*FAILED/);
      expect(out.join("")).toContain("report.json");
      expect(await main(["result", root, "--no-fail"])).toBe(EXIT.ok);
      out.length = 0;
      process.chdir(root);
      expect(await main(["result", "--json", "--no-fail"])).toBe(EXIT.ok);
      const json = JSON.parse(out.join(""));
      expect(json.qualityGate.status).toBe("failed");
      expect(json.report).toBe(path.join(".qualis", "report.json"));
      const empty = mkdtempSync(path.join(tmpdir(), "qualis-result-"));
      expect(await main(["result", empty])).toBe(EXIT.error);
      rmSync(empty, { recursive: true, force: true });
    } finally {
      process.chdir(cwd);
      vi.restoreAllMocks();
    }
  });

  it("exits with 2 on errors", async () => {
    quiet();
    expect(await main(["unknown"])).toBe(EXIT.error);
    expect(await main(["analyze", root, "--config", "missing.json"])).toBe(EXIT.error);
    vi.restoreAllMocks();
  });
});


describe("qualis analyze history", () => {
  it("keeps previous analyses in .qualis/history, pruned to --history", async () => {
    quiet();
    try {
      for (let i = 0; i < 3; i++) expect(await main(["analyze", root, "-q", "--no-fail", "--history", "2"])).toBe(EXIT.ok);
      const files = readdirSync(path.join(root, ".qualis/history"));
      expect(files).toHaveLength(2);
      for (const f of files) expect(f).toMatch(/^\d{8}T\d{6}(\d{3})?Z\.json$/);
      const latest = JSON.parse(readFileSync(path.join(root, ".qualis/report.json"), "utf8"));
      expect(latest.files[0].sha256).toMatch(/^[0-9a-f]{64}$/);
    } finally {
      vi.restoreAllMocks();
    }
  }, 120_000);
});

describe("qualis analyze tests.run", () => {
  it("runs the test commands, streams their output to stderr and can skip them", async () => {
    const out: string[] = [];
    const err: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => (out.push(String(chunk)), true));
    vi.spyOn(process.stderr, "write").mockImplementation((chunk) => (err.push(String(chunk)), true));
    try {
      const command = `${JSON.stringify(process.execPath)} -e "console.log('tests ran here')"`;
      expect(await main(["analyze", root, "--no-fail", "--run-tests", command])).toBe(EXIT.ok);
      expect(err.join("")).toContain(`$ ${command}`);
      expect(err.join("")).toContain("tests ran here");
      expect(out.join("")).not.toContain("tests ran here");
      err.length = 0;
      expect(await main(["analyze", root, "--no-fail", "--run-tests", command, "--no-run-tests"])).toBe(EXIT.ok);
      expect(err.join("")).not.toContain("tests ran here");
    } finally {
      vi.restoreAllMocks();
    }
  }, 60_000);
});
