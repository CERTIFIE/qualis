import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { EXIT, main } from "../src/cli.js";
import { safeText, securityWarnings } from "../src/format.js";
import { decideTrust } from "../src/trust.js";
import { quiet } from "./cli.helpers.js";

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
