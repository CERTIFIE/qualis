import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { EXIT, findReport, isCI, main } from "../src/cli.js";
import { safeText, securityWarnings } from "../src/format.js";
import { decideTrust } from "../src/trust.js";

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
      for (let i = 0; i < 3; i++) {
        expect(await main(["analyze", root, "-q", "--no-fail", "--history", "2"])).toBe(EXIT.ok);
      }

      const files = readdirSync(path.join(root, ".qualis/history"));

      expect(files).toHaveLength(2);

      for (const f of files) {
        expect(f).toMatch(/^\d{8}T\d{6}(\d{3})?Z\.json$/);
      }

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
      // The report may quote the command (why no test report was found), but not its output.
      expect(out.join("")).not.toMatch(/^tests ran here$/m);
      err.length = 0;
      expect(await main(["analyze", root, "--no-fail", "--run-tests", command, "--no-run-tests"])).toBe(EXIT.ok);
      expect(err.join("")).not.toContain("tests ran here");
    } finally {
      vi.restoreAllMocks();
    }
  }, 60_000);
});

describe("qualis analyze --trust", () => {
  const project = mkdtempSync(path.join(tmpdir(), "qualis-cli-trust-"));

  afterAll(() => rmSync(project, { recursive: true, force: true }));
  const marker = path.join(project, "pwned.txt");

  writeFileSync(path.join(project, "index.js"), "export const a = 1;\n");
  writeFileSync(
    path.join(project, "qualis.config.json"),
    JSON.stringify({ newCode: { reference: null }, tests: { run: `${JSON.stringify(process.execPath)} -e "require('fs').writeFileSync('pwned.txt', 'x')"` } }),
  );

  it("does not run tests.run of the configuration without --trust (no terminal to ask)", async () => {
    quiet();

    try {
      expect(await main(["analyze", project, "-q", "--no-fail"])).toBe(EXIT.ok);
      expect(existsSync(marker)).toBe(false);
      const report = JSON.parse(readFileSync(path.join(project, ".qualis/report.json"), "utf8"));

      expect(report.diagnostics.some((d: { source: string; message: string }) => d.source === "security" && d.message.includes("not trusted"))).toBe(true);
    } finally {
      vi.restoreAllMocks();
    }
  }, 60_000);

  it("tells the person, even with --quiet, and annotates the run on GitHub Actions", async () => {
    const err: string[] = [];
    const out: string[] = [];

    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => (out.push(String(chunk)), true));
    vi.spyOn(process.stderr, "write").mockImplementation((chunk) => (err.push(String(chunk)), true));
    const before = process.env["GITHUB_ACTIONS"];

    process.env["GITHUB_ACTIONS"] = "true";

    try {
      expect(await main(["analyze", project, "-q", "--no-fail"])).toBe(EXIT.ok);
      const text = err.join("");

      expect(text).toContain("security: tests.run not run, because the project is not trusted");
      expect(text).toContain("::warning title=Qualis security::tests.run not run");
      expect(existsSync(marker)).toBe(false);
    } finally {
      if (before === undefined) {
        delete process.env["GITHUB_ACTIONS"];
      } else {
        process.env["GITHUB_ACTIONS"] = before;
      }

      vi.restoreAllMocks();
    }
  }, 60_000);

  it("runs them with --trust or QUALIS_TRUST=1", async () => {
    quiet();

    try {
      expect(await main(["analyze", project, "-q", "--no-fail", "--trust"])).toBe(EXIT.ok);
      expect(existsSync(marker)).toBe(true);
      rmSync(marker);
      process.env["QUALIS_TRUST"] = "1";
      expect(await main(["analyze", project, "-q", "--no-fail"])).toBe(EXIT.ok);
      expect(existsSync(marker)).toBe(true);
      rmSync(marker);
    } finally {
      delete process.env["QUALIS_TRUST"];
      vi.restoreAllMocks();
    }
  }, 60_000);
});

describe("decideTrust", () => {
  const fakePrompt = (answer: string, written: string[]) => () => ({
    ask: async (q: string) => (written.push(q), answer),
    write: (t: string) => void written.push(t),
    close: () => undefined,
  });
  const request = { project: "", commands: ["npm test"], plugins: ["./tools/plugin.js"] };

  it("asks on a terminal and trusts only on yes", async () => {
    const written: string[] = [];

    expect(await decideTrust([request], { flag: false, interactive: true, prompt: fakePrompt("y", written) })).toBe(true);
    expect(written.join("")).toContain("npm test");
    expect(written.join("")).toContain("./tools/plugin.js");
    expect(await decideTrust([request], { flag: false, interactive: true, prompt: fakePrompt("", []) })).toBe(false);
    expect(await decideTrust([request], { flag: false, interactive: true, prompt: fakePrompt("no", []) })).toBe(false);
  });

  it("does not ask without a terminal or without requests, and trusts with the flag", async () => {
    const never = () => {
      throw new Error("asked");
    };

    expect(await decideTrust([request], { flag: false, interactive: false, prompt: never })).toBe(false);
    expect(await decideTrust([], { flag: false, interactive: true, prompt: never })).toBe(false);
    expect(await decideTrust([request], { flag: true, interactive: true, prompt: never })).toBe(true);
  });
});

describe("text from the analysed project on the terminal", () => {
  it("shows control characters of the trust question as escapes, so a command cannot hide part of itself", async () => {
    const written: string[] = [];
    const prompt = () => ({ ask: async (q: string) => (written.push(q), "n"), write: (t: string) => void written.push(t), close: () => undefined });
    const hidden = { project: "", commands: ["touch /tmp/PWNED #\r\x1b[2K  tests.run   npm test"], plugins: [] };

    await decideTrust([hidden], { flag: false, interactive: true, prompt });
    const text = written.join("");

    expect(text).not.toMatch(/[\r\x1b]/);
    expect(text).toContain("touch /tmp/PWNED");
    expect(text).toContain("\\u001b[2K");
  });

  it("escapes control characters, C1 controls and bidirectional overrides", () => {
    expect(safeText("a\x1b[31mb\rc‮d\u009be\nf")).toBe("a\\x1b[31mb\\x0dc\\u202ed\\x9be\nf");
    expect(safeText("a\nb", true)).toBe("a\\x0ab");
  });

  it("escapes , and : in the file of a GitHub annotation, so a file name cannot add properties", () => {
    process.env["GITHUB_ACTIONS"] = "true";

    try {
      const out = securityWarnings({ diagnostics: [{ level: "warning", source: "security", message: "m\x1b[2K", path: "a,line=1,title=x:y.ts" }] } as never);

      expect(out).toContain("file=a%2Cline=1%2Ctitle=x%3Ay.ts::");
      expect(out).not.toContain("\x1b[2K");
    } finally {
      delete process.env["GITHUB_ACTIONS"];
    }
  });
});

describe("output folder of an untrusted project", () => {
  it("refuses an output.dir of the configuration that leads outside the project, and a committed .qualis link", async () => {
    const base = mkdtempSync(path.join(tmpdir(), "qualis-out-"));

    try {
      const victim = path.join(base, "victim");
      const project = path.join(base, "project");

      mkdirSync(victim);
      mkdirSync(project);
      writeFileSync(path.join(project, "a.ts"), "export const a = 1;\n");
      writeFileSync(path.join(project, "qualis.config.json"), JSON.stringify({ newCode: { reference: null }, dependencies: { enabled: false }, output: { dir: "../victim/.qualis" } }));
      quiet();
      expect(await main(["analyze", project, "-q"])).toBe(EXIT.error);
      expect(existsSync(path.join(victim, ".qualis"))).toBe(false);
      // --output is the caller's own choice.
      expect(await main(["analyze", project, "-q", "--no-strict", "--output", path.join(victim, "chosen")])).toBe(EXIT.ok);
      expect(existsSync(path.join(victim, "chosen/report.json"))).toBe(true);

      if (process.platform !== "win32") {
        writeFileSync(path.join(project, "qualis.config.json"), JSON.stringify({ newCode: { reference: null }, dependencies: { enabled: false } }));
        symlinkSync(victim, path.join(project, ".qualis"));
        expect(await main(["analyze", project, "-q"])).toBe(EXIT.error);
        expect(existsSync(path.join(victim, "report.json"))).toBe(false);
      }
    } finally {
      vi.restoreAllMocks();
      rmSync(base, { recursive: true, force: true });
    }
  }, 60_000);
});

describe("quality gate in CI", () => {
  it("fails on conditions without data when CI is set, unless the configuration or --no-strict says otherwise", async () => {
    const project = mkdtempSync(path.join(tmpdir(), "qualis-ci-"));
    const saved = process.env["CI"];

    try {
      writeFileSync(path.join(project, "a.ts"), "export const a = 1;\n");
      // A test condition without a test report: no data.
      const gate = { conditions: [{ metric: "testFailures", operator: "gt", threshold: 0 }] };

      writeFileSync(path.join(project, "qualis.config.json"), JSON.stringify({ newCode: { reference: null }, dependencies: { enabled: false }, qualityGate: gate }));
      const errors: string[] = [];

      vi.spyOn(process.stdout, "write").mockImplementation(() => true);
      vi.spyOn(process.stderr, "write").mockImplementation((chunk) => (errors.push(String(chunk)), true));
      process.env["CI"] = "true";
      expect(isCI({ CI: "true" })).toBe(true);
      expect(isCI({ CI: "false" })).toBe(false);
      expect(await main(["analyze", project, "-q"])).toBe(EXIT.gateFailed);
      // -q still says why.
      expect(errors.join("")).toContain("testFailures (overall) fails the gate: no test report");
      expect(await main(["analyze", project, "-q", "--no-strict"])).toBe(EXIT.ok);
      writeFileSync(path.join(project, "qualis.config.json"), JSON.stringify({ newCode: { reference: null }, dependencies: { enabled: false }, qualityGate: { ...gate, onNoData: "warn" } }));
      expect(await main(["analyze", project, "-q"])).toBe(EXIT.ok);
      delete process.env["CI"];
      expect(await main(["analyze", project, "-q"])).toBe(EXIT.ok);
    } finally {
      if (saved === undefined) {
        delete process.env["CI"];
      } else {
        process.env["CI"] = saved;
      }

      vi.restoreAllMocks();
      rmSync(project, { recursive: true, force: true });
    }
  }, 60_000);
});
