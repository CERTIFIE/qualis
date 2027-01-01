import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Report } from "@qualis/schema";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Analyzer, ConfigResolver, SchemaValidator, UncoveredFiles } from "../src/index.js";
import { CLI_DIR, git, write } from "./analyze-test-kit.js";

// Put together here, so that this file, and the history of this repository, hold no value a scanner would report.
const PASSWORD = ["Tr0ub4", "dor&3"].join("");
const OTHER = ["Kx81", "qpZ!7v"].join("");
const EMAIL = ["giulia.ferraris", "gmail.com"].join("@");

let root: string;

const configure = (config: object = {}, folder = "") =>
  write(
    root,
    path.join(folder, "qualis.config.json"),
    JSON.stringify({
      plugins: ["@qualis/plugin-typescript"],
      newCode: { reference: null },
      dependencies: { enabled: false },
      ...config,
    }),
  );
const commit = (message: string) => {
  git(root, "add", "-A");
  git(root, "commit", "-qm", message);

  return git(root, "rev-parse", "--short", "HEAD").trim();
};
const analyze = (baseDir = root) => Analyzer.analyze({ baseDir, resolvePluginsFrom: [CLI_DIR] });
const past = (report: Report) => report.issues.filter((i) => i.ruleId.endsWith("-in-history"));

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "qualis-history-"));
  configure();
  write(root, "src/index.ts", "export const x = 1;\n");
  git(root, "init", "-q");
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("analyze: secrets and personal data in the git history", () => {
  it("reports a removed secret with the commit that had it, never with its value", async () => {
    write(root, "con fig/àpp.yml", `db:\n  password: ${PASSWORD}\n`);
    const name = commit("one");

    write(root, "con fig/àpp.yml", "db:\n  password: ${DB_PASSWORD}\n");
    commit("two");

    const report = await analyze();
    const [issue] = past(report);

    expect(past(report)).toHaveLength(1);

    expect(issue).toMatchObject({
      ruleId: "sensitive-data:secret-in-history",
      type: "security-hotspot",
      severity: "critical",
      path: "con fig/àpp.yml",
      isNew: false,
    });

    expect(issue?.message).toContain(`at line 2 of this file in commit ${name} of `);
    expect(JSON.stringify(report)).not.toContain(PASSWORD);
    expect(SchemaValidator.validate("report", report).errors).toEqual([]);
  });

  it("finds the secrets of deleted files, of code and of merged branches, once for each value", async () => {
    commit("start");
    git(root, "checkout", "-qb", "feature");
    write(root, "deploy.yml", `password: ${PASSWORD}\n`);
    write(root, "src/db.ts", `export const password = "${OTHER}";\n`);
    commit("add");
    write(root, "deploy.yml", `password: ${PASSWORD}\nport: 1\n`);
    commit("change");
    rmSync(path.join(root, "deploy.yml"));
    rmSync(path.join(root, "src/db.ts"));
    commit("remove");
    git(root, "checkout", "-q", "-");
    git(root, "merge", "-q", "--no-ff", "-m", "merge", "feature");

    expect(past(await analyze()).map((i) => i.path)).toEqual(["deploy.yml", "src/db.ts"]);
  });

  it("leaves to the other rules what the files still hold, also moved or accepted", async () => {
    write(root, "a.yml", `password: ${PASSWORD}\n`);
    write(root, "b.yml", `password: ${OTHER}\n`);
    write(root, "src/db.ts", `export const apiKey = "${OTHER}x";\n`);
    write(root, "people.txt", `${EMAIL}\n`);
    commit("one");
    git(root, "mv", "a.yml", "c.yml");
    write(root, "b.yml", `password: ${OTHER} # qualis-ignore-line\n`);
    write(root, "src/db.ts", `// moved\nexport const apiKey = "${OTHER}x";\n`);
    write(root, "people.txt", `a${EMAIL}\n`);
    commit("two");

    expect(past(await analyze())).toEqual([]);
  });

  it("makes one issue of the personal data of a file, and one of a file that holds secrets", async () => {
    write(root, "people.txt", `${EMAIL}\nb.${EMAIL}\n`);
    write(root, ".env", "PORT=3000\n");
    commit("one");
    git(root, "rm", "-q", "people.txt", ".env");
    commit("two");

    const issues = past(await analyze());

    expect(issues.map((i) => [i.path, i.ruleId.slice(15)])).toEqual([
      [".env", "secret-in-history"],
      ["people.txt", "personal-data-in-history"],
    ]);

    expect(issues[1]?.message).toContain("the first of 2 values");
  });

  it("marks as new what came after the reference", async () => {
    write(root, "old.yml", `password: ${PASSWORD}\n`);
    commit("one");
    git(root, "rm", "-q", "old.yml");
    commit("two");
    git(root, "tag", "base");
    write(root, "new.yml", `password: ${OTHER}\n`);
    commit("three");
    git(root, "rm", "-q", "new.yml");
    configure({ newCode: { reference: "base" } });
    commit("four");

    expect(past(await analyze()).map((i) => [i.path, i.isNew])).toEqual([
      ["new.yml", true],
      ["old.yml", false],
    ]);
  });

  it("follows the configuration of its rules and of the rules on the files", async () => {
    write(root, "a.yml", `password: ${PASSWORD}\n`);
    write(root, "b.yml", `password: ${OTHER}\n`);
    write(root, "test/people.txt", EMAIL);
    commit("one");
    git(root, "rm", "-q", "a.yml", "b.yml", "test/people.txt");
    commit("two");

    const files = async (config: object) => {
      configure(config);

      return past(await analyze()).map((i) => i.path);
    };

    expect(await files({ rules: { "sensitive-data:secret-in-history": { exclude: ["a.yml"] } } })).toEqual(["b.yml"]);
    expect(await files({ rules: { "sensitive-data:written-credential": "off" } })).toEqual([]);
    expect(await files({ exclude: ["b.yml"] })).toEqual(["a.yml"]);

    expect(
      await files({
        rules: { "sensitive-data:secret-in-history": "off", "sensitive-data:personal-data-in-history": "off" },
      }),
    ).toEqual([]);
  });

  it("reads only the part of the history of the analysed folder", async () => {
    write(root, "web/app.yml", `password: ${PASSWORD}\n`);
    write(root, "app.yml", `password: ${OTHER}\n`);
    configure({}, "web");
    commit("one");
    git(root, "rm", "-q", "web/app.yml", "app.yml");
    commit("two");

    expect(past(await analyze(path.join(root, "web"))).map((i) => i.path)).toEqual(["app.yml"]);

    const places = await UncoveredFiles.sensitiveData(ConfigResolver.load(root), ["web"]);

    expect(places).toHaveLength(1);
    expect(places[0]).toMatch(/^app\.yml in commit \w+: .*\(sensitive-data:secret-in-history\)$/);
  });

  it("says that a shallow clone has only a part of the history", async () => {
    write(root, "app.yml", `password: ${PASSWORD}\n`);
    commit("one");
    git(root, "rm", "-q", "app.yml");
    commit("two");
    const clone = path.join(root, "clone");

    git(root, "clone", "-q", "--depth", "1", `file://${root}`, clone);
    const report = await analyze(clone);

    expect(past(report)).toEqual([]);
    expect(report.diagnostics.some((d) => d.message.includes("because the clone is shallow"))).toBe(true);
  });
});
