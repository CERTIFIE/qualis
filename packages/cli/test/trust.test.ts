import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { ConfigResolver } from "@qualis/core";
import { EXIT, main, readReport, removeTempDirs, tempDir } from "./cli-test-kit.js";
import { Notices } from "../src/report/notices.js";
import { SafeText } from "../src/terminal/safe-text.js";
import { Trust } from "../src/trust.js";

const decideTrust = Trust.decide.bind(Trust);
const trustRequest = Trust.request.bind(Trust);
const safeText = (text: string, singleLine = false) => (singleLine ? SafeText.line(text) : SafeText.lines(text));
const securityWarnings = Notices.security.bind(Notices);
const loadConfig = ConfigResolver.load.bind(ConfigResolver);

const root = tempDir();

afterAll(removeTempDirs);

const quiet = () => {
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  vi.spyOn(process.stderr, "write").mockImplementation(() => true);
};

describe("qualis analyze --trust", () => {
  const project = mkdtempSync(path.join(tmpdir(), "qualis-cli-trust-"));

  afterAll(() => rmSync(project, { recursive: true, force: true }));
  const marker = path.join(project, "pwned.txt");

  writeFileSync(path.join(project, "index.js"), "export const a = 1;\n");

  writeFileSync(
    path.join(project, "qualis.config.json"),
    JSON.stringify({
      newCode: { reference: null },
      tests: { run: `${JSON.stringify(process.execPath)} -e "require('fs').writeFileSync('pwned.txt', 'x')"` },
    }),
  );

  it("does not run tests.run of the configuration without --trust (no terminal to ask)", async () => {
    quiet();

    try {
      expect(await main(["analyze", project, "-q", "--no-fail"])).toBe(EXIT.ok);
      expect(existsSync(marker)).toBe(false);
      const report = readReport(path.join(project, ".qualis/report.json"));

      expect(
        report.diagnostics.some(
          (d: { source: string; message: string }) => d.source === "security" && d.message.includes("not trusted"),
        ),
      ).toBe(true);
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
      expect(await main(["analyze", project, "-q", "--no-fail", "--force"])).toBe(EXIT.ok);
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
    ask: (q: string) => {
      written.push(q);

      return Promise.resolve(answer);
    },
    write: (t: string) => void written.push(t),
    close: () => undefined,
  });
  const request = { project: "", commands: ["npm test"], plugins: ["./tools/plugin.js"] };

  it("asks on a terminal and trusts only on yes", async () => {
    const written: string[] = [];

    expect(await decideTrust([request], { flag: false, interactive: true, prompt: fakePrompt("y", written) })).toBe(
      true,
    );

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

describe("trustRequest", () => {
  it("asks about an executable linter configuration, not a declarative one", async () => {
    const dir = mkdtempSync(path.join(root, "linters-"));
    const options = { resolveFrom: [], commandsOverridden: false };

    writeFileSync(path.join(dir, ".eslintrc.json"), "{}");
    expect(trustRequest("", loadConfig(dir), options)).toBeNull();

    writeFileSync(path.join(dir, "eslint.config.js"), "export default [];");
    const request = trustRequest("app", loadConfig(dir), options);

    expect(request?.linters).toEqual(["eslint.config.js"]);
    expect(trustRequest("", loadConfig(dir), { ...options, readsLinters: false })).toBeNull();

    const written: string[] = [];

    await decideTrust(request ? [request] : [], {
      flag: false,
      interactive: true,
      prompt: () => ({
        ask: () => Promise.resolve("n"),
        write: (t: string) => void written.push(t),
        close: () => undefined,
      }),
    });

    expect(written.join("")).toContain("app: linter      eslint.config.js");
  });
});

describe("text from the analysed project on the terminal", () => {
  it("shows control characters of the trust question as escapes, so a command cannot hide part of itself", async () => {
    const written: string[] = [];
    const prompt = () => ({
      ask: (q: string) => {
        written.push(q);

        return Promise.resolve("n");
      },
      write: (t: string) => void written.push(t),
      close: () => undefined,
    });
    const hidden = { project: "", commands: ["touch /tmp/PWNED #\r\x1b[2K  tests.run   npm test"], plugins: [] };

    await decideTrust([hidden], { flag: false, interactive: true, prompt });
    const text = written.join("");

    expect(text.includes("\r") || text.includes("\x1b")).toBe(false);
    expect(text).toContain("touch /tmp/PWNED");
    expect(text).toContain("\\u001b[2K");
  });

  it("escapes control characters, C1 controls and bidirectional overrides", () => {
    expect(safeText("a\x1b[31mb\rc\u202ed\u009be\nf")).toBe("a\\x1b[31mb\\x0dc\\u202ed\\x9be\nf");
    expect(safeText("a\nb", true)).toBe("a\\x0ab");
  });

  it("escapes , and : in the file of a GitHub annotation, so a file name cannot add properties", () => {
    process.env["GITHUB_ACTIONS"] = "true";

    try {
      const out = securityWarnings({
        diagnostics: [{ level: "warning", source: "security", message: "m\x1b[2K", path: "a,line=1,title=x:y.ts" }],
      } as never);

      expect(out).toContain("file=a%2Cline=1%2Ctitle=x%3Ay.ts::");
      expect(out).not.toContain("\x1b[2K");
    } finally {
      delete process.env["GITHUB_ACTIONS"];
    }
  });
});
