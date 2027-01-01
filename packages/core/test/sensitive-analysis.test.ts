import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Report } from "@qualis/schema";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Analyzer, ConfigResolver, SchemaValidator, UncoveredFiles } from "../src/index.js";
import { CLI_DIR, git, write } from "./analyze-test-kit.js";

const PASSWORD = ["Tr0ub4", "dor&3"].join("");
const TOKEN = ["npm_", "q7Rz2LmX9vKc4TnB8wYp3HsD6fJg1NaE5uQe"].join("");
const EMAIL = ["giulia.ferraris", "gmail.com"].join("@");

let root: string;

const configure = (config: object = {}) =>
  write(
    root,
    "qualis.config.json",
    JSON.stringify({
      plugins: ["@qualis/plugin-typescript"],
      newCode: { reference: null },
      dependencies: { enabled: false },
      ...config,
    }),
  );
const analyze = () => Analyzer.analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR] });
const found = (report: Report) =>
  report.issues.filter((i) => i.ruleId.startsWith("sensitive-data:")).map((i) => `${i.path} ${i.ruleId.slice(15)}`);

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "qualis-sensitive-"));
  configure();
  write(root, "src/index.ts", "export const x = 1;\n");
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("analyze: secrets and personal data", () => {
  it("reports the files git does not ignore, and those it tracks in spite of .gitignore", async () => {
    git(root, "init", "-q");
    write(root, "tracked/.env", "PORT=3000\n");
    git(root, "add", "tracked/.env");
    write(root, ".gitignore", ".env\n");
    write(root, "ignored/.env", `DB_PASSWORD=${PASSWORD}\n`);
    write(root, "build/deploy.yml", `password: ${PASSWORD}\n`);

    const report = await analyze();

    expect(found(report)).toEqual(["build/deploy.yml written-credential", "tracked/.env secret-file"]);
    expect(report.measures.overall.issues.vulnerabilities).toBe(1);
    expect(report.qualityGate.status).toBe("failed");
    expect(report.analysis.phases?.filter((p) => p.name === "files")).toHaveLength(1);
    expect(SchemaValidator.validate("report", report).errors).toEqual([]);
  });

  it("never writes a value in the report, not even in the sources it includes", async () => {
    git(root, "init", "-q");
    configure({ output: { includeSources: true } });

    write(
      root,
      "src/client.ts",
      `export const token = "${TOKEN}";\nexport const password = "${PASSWORD}";\nexport const to = "${EMAIL}";\n`,
    );

    write(root, "app.yml", `password: ${PASSWORD}\n`);

    const report = await analyze();
    const text = JSON.stringify(report);

    expect(found(report)).toHaveLength(3);
    expect([TOKEN, PASSWORD, EMAIL].filter((value) => text.includes(value))).toEqual([]);

    expect(report.files.find((f) => f.path === "src/client.ts")?.source).toContain(
      `token = "${"*".repeat(TOKEN.length)}";`,
    );
  });

  it("reports once a credential that the plugin finds in the code", async () => {
    git(root, "init", "-q");
    write(root, "src/client.ts", `export const accessToken = "${TOKEN}";\n`);

    const report = await analyze();

    expect(report.issues.map((i) => i.ruleId)).toEqual(["typescript:no-hardcoded-credentials"]);
  });

  it("makes one issue of the personal data of a file, on the first new value", async () => {
    git(root, "init", "-q");
    configure({ newCode: { reference: "HEAD" } });
    write(root, "people.txt", `${EMAIL}\n`);
    git(root, "add", ".");
    git(root, "commit", "-qm", "one");
    write(root, "people.txt", `${EMAIL}\nluca.${EMAIL}\n`);

    const [issue] = (await analyze()).issues;

    expect(issue).toMatchObject({ isNew: true, range: { startLine: 2 }, type: "security-hotspot" });
    expect(issue?.message).toContain("the first of 2 values");
  });

  it("follows the rules of the configuration and the scope of test code", async () => {
    git(root, "init", "-q");

    configure({
      rules: {
        "sensitive-data:secret-file": "off",
        "sensitive-data:written-credential": { severity: "minor", exclude: ["samples/**"] },
      },
    });

    write(root, ".env", "PORT=3000\n");
    write(root, "app.yml", `password: ${PASSWORD}\n`);
    write(root, "samples/app.yml", `password: ${PASSWORD}\n`);
    write(root, "test/people.txt", EMAIL);
    write(root, "test/.npmrc", TOKEN);

    const report = await analyze();

    expect(found(report)).toEqual(["app.yml written-credential", "test/.npmrc api-token"]);
    expect(report.issues[0]?.severity).toBe("minor");
    expect(report.diagnostics.filter((d) => d.message.includes("Unknown rule"))).toEqual([]);
  });

  it("reads UTF-16 files, and says which files are too large", async () => {
    git(root, "init", "-q");
    writeFileSync(path.join(root, "app.ini"), `\uFEFFpassword=${PASSWORD}`, "utf16le");
    write(root, "dump.sql", " ".repeat(2 * 1024 * 1024 + 1));

    const report = await analyze();

    expect(found(report)).toEqual(["app.ini written-credential"]);
    expect(report.diagnostics.some((d) => d.message.endsWith("personal data: dump.sql"))).toBe(true);
  });

  it("says that it does not look outside a git work tree", async () => {
    write(root, ".env", `DB_PASSWORD=${PASSWORD}\n`);

    const report = await analyze();

    expect(found(report)).toEqual([]);
    expect(report.rules.some((r) => r.plugin === "sensitive-data")).toBe(false);
    expect(report.diagnostics.some((d) => d.message.includes("not in a git work tree"))).toBe(true);
  });
});

describe("the files of a solution outside its projects", () => {
  it("tells where the secrets are, not what they are", async () => {
    const config = ConfigResolver.load(root);

    expect(await UncoveredFiles.sensitiveData(config, ["web"])).toEqual([]);
    git(root, "init", "-q");
    write(root, "web/.env", `DB_PASSWORD=${PASSWORD}\n`);
    write(root, "compose.yml", `db:\n  password: ${PASSWORD}\n`);

    const places = await UncoveredFiles.sensitiveData(config, ["web"]);

    expect(places).toEqual([
      "compose.yml:2: Passwords should not be written in versioned files (sensitive-data:written-credential)",
    ]);
  });
});
