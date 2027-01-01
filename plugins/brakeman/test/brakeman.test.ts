import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RULES as RUBY_RULES } from "../../ruby/src/rules.js";
import { RULE_OF, RULES } from "../src/rules.js";
import { analyse, APPLICATION, temporary } from "./project.js";

const BIN = temporary();
const NOTES = path.join(BIN, "notes.jsonl");

afterEach(() => vi.unstubAllEnvs());

/** Puts in PATH a Brakeman that runs this code of Node.js, and notes its arguments. */
function fakeBrakeman(code: string): void {
  const start = `
    const fs = require("node:fs");
    const note = { args: process.argv.slice(2), config: fs.readFileSync("config.yml", "utf8"), env: process.env };
    fs.appendFileSync(${JSON.stringify(NOTES)}, JSON.stringify(note) + "\\n");
    const report = (warnings, errors = []) => fs.writeFileSync("report.json", JSON.stringify({ warnings, errors }));
  `;

  writeFileSync(NOTES, "");
  writeFileSync(path.join(BIN, "brakeman"), `#!${process.execPath}\n${start}\n${code}\n`, { mode: 0o755 });
  vi.stubEnv("PATH", BIN);
}

const notes = () =>
  readFileSync(NOTES, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as { args: string[]; config: string; env: Record<string, string> });

const warning = (check: string, file: string, line: number | null) => ({
  check_name: check,
  message: `${check} found`,
  file,
  line,
  confidence: "High",
});

describe("the rules of the Brakeman pack", () => {
  it("have one rule for each check, and replace rules that exist", () => {
    const ruby = new Set(RUBY_RULES.map(({ definition }) => definition.id));
    const checks = [...RULE_OF.values()];

    expect(new Set(checks)).toEqual(new Set(RULES.map((rule) => rule.id)));
    expect(RULES.flatMap((rule) => rule.supersedes ?? []).filter((id) => !ruby.has(id))).toEqual([]);
    expect(RULE_OF.get("SQL")).toBe("brakeman:sql-injection");
    expect(RULE_OF.get("SQLCVEs")).toBe("brakeman:known-vulnerability");
  });
});

describe.skipIf(process.platform === "win32")("the run of Brakeman", () => {
  it("makes an issue of each warning, on the text of its line", async () => {
    fakeBrakeman(
      `report(${JSON.stringify([warning("SQL", "app/models/a.rb", 2), warning("WeakHash", "app/models/a.rb", 1)])})`,
    );

    const { issues, logs } = await analyse({
      "config/application.rb": APPLICATION,
      "app/models/a.rb": "class A\n  where(x)  \nend\n",
    });

    expect(issues).toEqual({
      "app/models/a.rb": [
        {
          ruleId: "brakeman:sql-injection",
          message: "SQL found (confidence: high)",
          range: { startLine: 2, startColumn: 3, endLine: 2, endColumn: 11 },
        },
      ],
    });

    expect(logs).toEqual([]);
  });

  it("reports what concerns a version on the application, and says what it cannot place", async () => {
    const warnings = [
      warning("EOLRails", "Gemfile.lock", 12),
      warning("SQL", "app/models/b.rb", null),
      warning("CrossSiteScripting", "app/views/a.html.haml", 1),
      warning("Send", "app/views/b.html.haml", 1),
      warning("NewCheck", "app/models/b.rb", 1),
    ];

    fakeBrakeman(`report(${JSON.stringify(warnings)}, [{ error: "lib/c.rb: parse error" }])`);

    const { issues, logs } = await analyse({ "config/application.rb": APPLICATION, "app/models/b.rb": "" });
    const at = (file: string) => issues[file]?.map((issue) => [issue.ruleId, issue.range]);

    expect(at("config/application.rb")).toEqual([
      ["brakeman:unsupported-version", { startLine: 1, startColumn: 1, endLine: 1, endColumn: 12 }],
    ]);

    expect(at("app/models/b.rb")).toEqual([
      ["brakeman:sql-injection", { startLine: 1, startColumn: 1, endLine: 1, endColumn: 2 }],
    ]);

    expect(logs).toEqual([
      ["warning", "Brakeman has warnings on files that are not analysed: app/views/a.html.haml and 1 more"],
      ["warning", "Brakeman has warnings of checks without a rule: NewCheck"],
      ["warning", "Brakeman could not read a part of the application: lib/c.rb: parse error"],
    ]);
  });

  it("is one for each application, out of it and with an empty configuration", async () => {
    fakeBrakeman(`report([${JSON.stringify(warning("SQL", "a.rb", 1))}])`);
    vi.stubEnv("BUNDLE_GEMFILE", "Gemfile");

    const files = { "a/config/application.rb": APPLICATION, "a/a.rb": "x", "b/config/application.rb": APPLICATION };
    const { folder, issues } = await analyse({ ...files, "b/a.rb": "x", "b/test/dummy/config/application.rb": "" });

    expect(Object.keys(issues)).toEqual(["a/a.rb", "b/a.rb"]);

    expect(notes().map(({ args }) => args.find((arg) => arg.startsWith("--path")))).toEqual([
      `--path=${folder}/a/`,
      `--path=${folder}/b/`,
    ]);

    expect(notes()[0]).toMatchObject({ config: "--- {}\n" });
    expect(notes()[0]?.args).toEqual(expect.arrayContaining(["--config-file=config.yml", "--confidence-level=2"]));
    expect(notes()[0]?.args).not.toContain("--run-all-checks");
    expect(notes()[0]?.env).not.toHaveProperty("BUNDLE_GEMFILE");
  });

  it("follows the options and the rules that are on", async () => {
    fakeBrakeman("report([])");

    await analyse(
      { "config/application.rb": APPLICATION },
      { rules: ["brakeman:weak-hash"], options: { confidence: "high", timeoutMinutes: 1 } },
    );

    expect(notes()[0]?.args).toEqual(expect.arrayContaining(["--run-all-checks", "--confidence-level=3"]));
  });

  it("stops the pack when it fails or has nothing to read", async () => {
    fakeBrakeman('console.error("no such option"); process.exitCode = 1');

    await expect(analyse({ "config/application.rb": APPLICATION })).rejects.toThrow("Brakeman failed: no such option");
    await expect(analyse({ "a.rb": "x" })).rejects.toThrow("no Ruby on Rails application was found");
  });
});
