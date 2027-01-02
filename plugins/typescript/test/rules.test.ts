import { describe, expect, it } from "vitest";
import type { FileAnalysis } from "@qualis/plugin-api";
import { RULES } from "../src/index.js";
import { analyzeSnippet } from "./helpers.js";

const ruleIds = (analysis: FileAnalysis) => analysis.issues.map((i) => i.ruleId);

/** Whether an example is written in JSX. */
const isMarkup = (example: string) => /(=|=>|\(|return|&&|\?)\s*<[a-z>]/i.test(example);

describe("rule examples", () => {
  const definitions = RULES.map((r) => r.definition);

  it("every rule has authoritative references and documentation", () => {
    expect(definitions.filter((rule) => rule.references.length === 0).map((rule) => rule.id)).toEqual([]);

    expect(
      definitions
        .filter((rule) => rule.references.some((ref) => !ref.url.startsWith("https://")))
        .map((rule) => rule.id),
    ).toEqual([]);

    expect(definitions.filter((rule) => rule.description.length <= 20).map((rule) => rule.id)).toEqual([]);
    expect(definitions.filter((rule) => rule.rationale.length <= 40).map((rule) => rule.id)).toEqual([]);
  });

  /** The rules that need a whole project have their examples in `modules.test.ts`. */
  const ofFiles = definitions.filter(({ id }) => !/:(import-cycle|undeclared-package)$/.test(id));
  const noncompliant = ofFiles.flatMap((d) => (d.noncompliantExample ? [[d.id, d.noncompliantExample] as const] : []));
  const compliant = ofFiles.flatMap((d) => (d.compliantExample ? [[d.id, d.compliantExample] as const] : []));

  it.each(noncompliant)("%s reports its noncompliant example", async (id, example) => {
    const result = await analyzeSnippet(example, {
      ext: isMarkup(example) ? ".tsx" : ".ts",
    });

    expect(ruleIds(result)).toContain(id);
  });

  it.each(compliant)("%s accepts its compliant example", async (id, example) => {
    expect(ruleIds(await analyzeSnippet(example, { ext: isMarkup(example) ? ".tsx" : ".ts" }))).not.toContain(id);
  });
});

describe("specific rule behaviour", () => {
  it("function-complexity uses the max parameter", async () => {
    const code =
      "export function f(a: number) {\n  if (a > 1) return 1;\n  if (a > 2) return 2;\n  return a > 3 ? 3 : 0;\n}\n";
    const strict = await analyzeSnippet(code, { params: { "typescript:function-complexity": { max: 3 } } });

    expect(strict.issues.find((i) => i.ruleId === "typescript:function-complexity")?.message).toContain("is 4 (max 3)");
    const relaxed = await analyzeSnippet(code);

    expect(ruleIds(relaxed)).not.toContain("typescript:function-complexity");
  });

  it("file-too-long counts lines of code only", async () => {
    const code = Array.from({ length: 12 }, (_, i) => `export const v${i} = ${i}; // comment`).join("\n");
    const result = await analyzeSnippet(code, { params: { "typescript:file-too-long": { max: 10 } } });

    expect(ruleIds(result)).toContain("typescript:file-too-long");
  });

  it("reports dangerouslySetInnerHTML as a hotspot unless the HTML is a constant string", async () => {
    const result = await analyzeSnippet(
      [
        "const script = `document.documentElement.dataset.theme = 'dark'`;",
        "declare const html: string;",
        "export const A = () => <script dangerouslySetInnerHTML={{ __html: script }} />;",
        "export const B = () => <div dangerouslySetInnerHTML={{ __html: '<b>x</b>' }} />;",
        "export const C = () => <div dangerouslySetInnerHTML={{ __html: html }} />;",
        "",
      ].join("\n"),
      { ext: ".tsx" },
    );
    const byLine = result.issues.map((i) => `${i.range.startLine}:${i.ruleId}`);

    expect(byLine.filter((l) => l.includes("dangerous-html-review"))).toEqual(["5:typescript:dangerous-html-review"]);
    expect(ruleIds(result)).not.toContain("typescript:no-unsafe-html-sink");

    expect(RULES.find((r) => r.definition.id === "typescript:dangerous-html-review")?.definition.type).toBe(
      "security-hotspot",
    );
  });
});

describe("SQL rules", () => {
  it("does not flag tagged SQL templates or parameterized calls", async () => {
    const code =
      "declare const sql: any, db: any, table: string, id: string;\nawait sql`SELECT * FROM t WHERE id = ${id}`;\nawait db.query(`SELECT * FROM t WHERE id = $1`, [id]);\n";
    const result = await analyzeSnippet(code);

    expect(ruleIds(result)).not.toContain("typescript:no-sql-injection");
    expect(ruleIds(result)).not.toContain("typescript:dynamic-sql-review");
  });

  it("treats const strings interpolated into SQL as constant text", async () => {
    const result = await analyzeSnippet(
      [
        "declare const db: any, table: string, id: string;",
        "const COLUMNS = 't.hash, t.height';",
        "const ALL = `${COLUMNS}, t.time`;",
        "let mutable = 't.hash'; // never reassigned: constant text",
        "db.query(`select ${COLUMNS} from txs t where t.height = $1`, [id]);",
        "db.query(`select ${ALL} from txs t`);",
        "db.query('select ' + COLUMNS + ' from txs t');",
        "db.query(`select ${mutable} from txs t`);",
        "db.query(`select ${COLUMNS} from ${table}`);",
        "const NAME = 'admin';",
        "db.query(`select * from users where name = ${NAME}`);",
        "",
      ].join("\n"),
    );
    const byLine = result.issues.filter((i) => i.ruleId.includes("sql")).map((i) => `${i.range.startLine}:${i.ruleId}`);

    expect(byLine).toEqual(["9:typescript:dynamic-sql-review"]);
  });

  it("classifies interpolated identifiers as a hotspot and values as a vulnerability", async () => {
    const result = await analyzeSnippet(
      'declare const db: any, table: string, name: string;\ndb.query(`SELECT * FROM ${table}`);\ndb.query(`SELECT * FROM t WHERE name = \'${name}\'`);\ndb.query("DELETE FROM t WHERE id IN (" + name + ")");\n',
    );
    const byLine = result.issues.map((i) => `${i.range.startLine}:${i.ruleId}`);

    expect(byLine).toContain("2:typescript:dynamic-sql-review");
    expect(byLine).toContain("3:typescript:no-sql-injection");
    expect(byLine).toContain("4:typescript:no-sql-injection");
  });
});

describe.each([true, false])("SQL data flow and value types (type information: %s)", (typeCheck) => {
  const sqlIssues = async (code: string) =>
    (await analyzeSnippet(code, { typeCheck })).issues
      .filter((i) => i.ruleId.includes("sql"))
      .map((i) => `${i.range.startLine}:${i.ruleId}`);

  it("follows SQL built in a const of the same function", async () => {
    const code = [
      "declare const db: { query(sql: string): unknown };",
      "export function find(name: string) {",
      '  const sql = "SELECT * FROM users WHERE name = \'" + name + "\'";',
      "  return db.query(sql);",
      "}",
      "export function order(column: string) {",
      "  const sql = `SELECT * FROM users ORDER BY ${column}`;",
      "  return db.query(sql);",
      "}",
      "export function fixed() {",
      '  const sql = "SELECT * FROM users";',
      "  return db.query(sql);",
      "}",
      "",
    ].join("\n");

    expect(await sqlIssues(code)).toEqual(["4:typescript:no-sql-injection", "8:typescript:dynamic-sql-review"]);
  });

  it("follows let, reassignments, +=, join, push, const chains and object properties", async () => {
    const code = [
      "declare const db: { query(sql: string): unknown };",
      "export function letReassigned(name: string, admin: boolean) {",
      "  let sql = 'SELECT * FROM users';",
      '  if (admin) sql = "SELECT * FROM users WHERE name = \'" + name + "\'";',
      "  return db.query(sql);",
      "}",
      "export function appended(name: string) {",
      "  let sql = 'SELECT * FROM users WHERE 1 = 1';",
      '  sql += " AND name = \'" + name + "\'";',
      "  return db.query(sql);",
      "}",
      "export function selfAssigned(name: string) {",
      "  let sql = 'SELECT * FROM users WHERE 1 = 1';",
      "  sql = sql + ` AND name = '${name}'`;",
      "  return db.query(sql);",
      "}",
      "export function joined(name: string) {",
      "  const parts = ['SELECT * FROM users', 'WHERE name =', name];",
      "  return db.query(parts.join(' '));",
      "}",
      "export function pushed(name: string) {",
      "  const parts = ['SELECT * FROM users WHERE'];",
      "  parts.push(`name = '${name}'`);",
      "  return db.query(parts.join(' '));",
      "}",
      "export function chained(name: string) {",
      "  const a = `SELECT * FROM users WHERE name = '${name}'`;",
      "  const b = a;",
      "  return db.query(b);",
      "}",
      "export function twoVariables(name: string) {",
      "  const where = `WHERE name = '${name}'`;",
      "  const sql = 'SELECT * FROM users ' + where;",
      "  return db.query(sql);",
      "}",
      "export function property(name: string) {",
      "  const parts = { sql: `SELECT * FROM users WHERE name = '${name}'` };",
      "  return db.query(parts.sql);",
      "}",
      "",
    ].join("\n");

    expect(await sqlIssues(code)).toEqual([
      "5:typescript:no-sql-injection",
      "10:typescript:no-sql-injection",
      "15:typescript:no-sql-injection",
      "19:typescript:no-sql-injection",
      "24:typescript:no-sql-injection",
      "29:typescript:no-sql-injection",
      "34:typescript:no-sql-injection",
      "38:typescript:no-sql-injection",
    ]);
  });

  it("resolves names by scope: a safe inner binding shadows a tainted outer one", async () => {
    const code = [
      "declare const db: { query(sql: string): unknown };",
      "declare const SAFE: string[];",
      "export function shadows(name: string) {",
      "  const sql = `SELECT * FROM users WHERE name = '${name}'`;",
      "  for (const sql of SAFE) db.query(sql);",
      "  for (let i = 0, sql = 'SELECT 1'; i < 1; i++) db.query(sql);",
      "  try { db.query('SELECT 1'); } catch (sql) { db.query(sql as string); }",
      "  { const sql = 'SELECT * FROM users'; db.query(sql); }",
      "  return sql;",
      "}",
      "export function hoisted(name: string) {",
      "  return run();",
      '  function run() { return db.query(QUERY + name + "\'"); }',
      "}",
      'const QUERY = "SELECT * FROM users WHERE name = \'";',
      "",
    ].join("\n");

    expect(await sqlIssues(code)).toEqual(["13:typescript:no-sql-injection"]);
  });

  it("does not report numbers and booleans inserted as values", async () => {
    const code = [
      "declare const db: { query(sql: string): unknown };",
      "export function byId(id: number, active: boolean, raw: string) {",
      "  db.query(`SELECT * FROM users WHERE id = ${id} AND active = ${active}`);",
      "  db.query(`SELECT * FROM users WHERE id = ${Number(raw)}`);",
      "  db.query(`SELECT * FROM users WHERE id = ${raw}`);",
      "}",
      "",
    ].join("\n");

    expect(await sqlIssues(code)).toEqual(["5:typescript:no-sql-injection"]);
  });
});

describe("resolved callees and constants", () => {
  it("reports weak hashes as a hotspot to review, not a vulnerability", () => {
    expect(RULES.find((r) => r.definition.id === "typescript:no-weak-hash")!.definition.type).toBe("security-hotspot");
  });

  it("follows const aliases of dangerous functions and const algorithm names", async () => {
    const code = [
      'import { exec } from "node:child_process";',
      'import { createHash } from "node:crypto";',
      "declare const cmd: string;",
      "const run = exec;",
      "run(cmd);",
      'const ALG = "md5";',
      "createHash(ALG);",
      'const LS = "ls -la";',
      "exec(LS);",
      "",
    ].join("\n");
    const byLine = (await analyzeSnippet(code)).issues.map((i) => `${i.range.startLine}:${i.ruleId}`);

    expect(byLine).toContain("5:typescript:no-os-command-injection");
    expect(byLine).toContain("7:typescript:no-weak-hash");
    expect(byLine).not.toContain("9:typescript:no-os-command-injection");
  });

  it("follows util.promisify of a dangerous function", async () => {
    const code = [
      'import { exec } from "node:child_process";',
      'import { promisify } from "node:util";',
      "declare const cmd: string;",
      "const run = promisify(exec);",
      "await run(cmd);",
      "",
    ].join("\n");
    const byLine = (await analyzeSnippet(code)).issues.map((i) => `${i.range.startLine}:${i.ruleId}`);

    expect(byLine).toContain("5:typescript:no-os-command-injection");
  });

  it("does not take a parameter or a local function named like an import for the import", async () => {
    const code = [
      'import { exec } from "node:child_process";',
      "export function f(exec: (s: string) => void, cmd: string) {",
      "  exec(cmd);",
      "}",
      "export function g(cmd: string) {",
      "  const exec = (s: string) => s.length;",
      "  return exec(cmd);",
      "}",
      "export const h = (cmd: string) => exec(cmd);",
      "",
    ].join("\n");
    const byLine = (await analyzeSnippet(code)).issues
      .filter((i) => i.ruleId === "typescript:no-os-command-injection")
      .map((i) => i.range.startLine);

    expect(byLine).toEqual([9]);
  });

  it("only reports child_process functions resolved from the module", async () => {
    const result = await analyzeSnippet("const exec = (s: string) => s;\ndeclare const cmd: string;\nexec(cmd);\n");

    expect(ruleIds(result)).not.toContain("typescript:no-os-command-injection");
    const required = await analyzeSnippet(
      'const cp = require("child_process");\ndeclare const cmd: string;\ncp.execSync("ls " + cmd);\n',
      { ext: ".js" },
    );

    expect(ruleIds(required)).toContain("typescript:no-os-command-injection");
  });
});

describe("accepted code and suppressions", () => {
  it("ignores key names and placeholders in credential rules", async () => {
    const result = await analyzeSnippet(
      'const resetPassword = "reset-password";\nconst apiKey = "...";\nconst label = { password: "Your password" };\n',
    );

    expect(ruleIds(result)).not.toContain("typescript:no-hardcoded-credentials");
  });

  it("accepts documented fall-through and terminating if/else", async () => {
    const code =
      "declare const x: number;\ndeclare function a(): void;\nswitch (x) {\n  case 1:\n    a();\n    // falls through\n  case 2:\n    if (x) { return; } else { throw new Error(); }\n  case 3:\n    break;\n}\n";
    const result = await analyzeSnippet(code);

    expect(ruleIds(result)).not.toContain("typescript:no-fallthrough");
  });

  it("does not treat prose comments as commented-out code", async () => {
    const result = await analyzeSnippet(
      "// This function returns the total amount, see the spec.\n// eslint-disable-next-line no-console\nexport const total = 1;\n",
    );

    expect(ruleIds(result)).not.toContain("typescript:commented-out-code");
  });

  it("honours suppression comments", async () => {
    const code =
      '// qualis-ignore-next-line typescript:no-eval -- reviewed\neval("1");\neval("2"); // qualis-ignore-line\neval("3");\n';
    const result = await analyzeSnippet(code);

    expect(result.issues.filter((i) => i.ruleId === "typescript:no-eval").map((i) => i.range.startLine)).toEqual([4]);
  });

  it("reports precise 1-based ranges", async () => {
    const result = await analyzeSnippet("const a = 1;\nif (a == 2) {}\n");
    const issue = result.issues.find((i) => i.ruleId === "typescript:strict-equality")!;

    expect(issue.range).toEqual({ startLine: 2, startColumn: 7, endLine: 2, endColumn: 9 });
  });
});

describe("no-floating-promises and node:test", () => {
  it("accepts top-level test definitions but not unawaited subtests", async () => {
    const code = `import { describe, test } from "node:test";
declare module "node:test" {
  export function test(name: string, fn: (t: { test(name: string, fn: () => void): Promise<void> }) => unknown): Promise<void>;
  export function describe(name: string, fn: () => void): Promise<void>;
  export namespace test { function skip(name: string, fn: () => void): Promise<void>; }
}
describe("suite", () => {});
test.skip("later", () => {});
test("top", async (t) => {
  t.test("sub", () => {});
});
`;
    const result = await analyzeSnippet(code, { nodeTypes: true });
    const lines = result.issues
      .filter((i) => i.ruleId === "typescript:no-floating-promises")
      .map((i) => i.range.startLine);

    expect(lines).toEqual([10]);
  });
});

describe("no-floating-promises and promise chains", () => {
  it("treats catch().finally() as handled and then().finally() as not handled", async () => {
    const code = `declare function main(): Promise<void>;
main().catch(() => undefined).finally(() => undefined);
main().then(() => undefined).finally(() => undefined);
`;
    const result = await analyzeSnippet(code);

    expect(
      result.issues.filter((i) => i.ruleId === "typescript:no-floating-promises").map((i) => i.range.startLine),
    ).toEqual([3]);
  });
});
