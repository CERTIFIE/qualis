import { describe, expect, it } from "vitest";
import { analyzeSnippet, inLines, linesOf } from "./helpers.js";

/** The lines of a snippet reported as an injection, and those to review. */
async function sqlOf(statements: string[]) {
  return {
    injection: await inLines("no-sql-injection", statements),
    review: await inLines("dynamic-sql-review", statements),
  };
}

const WHERE = "SELECT a FROM t WHERE x = ";

describe("values inserted into SQL", () => {
  it("trusts the numbers and booleans of annotations and conversions", async () => {
    const { injection } = await sqlOf([
      "function f(a: 1 | 2, b: (number), c: true, d: bigint, e: string, g, h: 'x', i: number | string, j: false) {",
      `db.query("${WHERE}" + a);`,
      `db.query("${WHERE}" + b);`,
      `db.query("${WHERE}" + c);`,
      `db.query("${WHERE}" + d);`,
      `db.query("${WHERE}" + j);`,
      `db.query("${WHERE}" + parseInt(e, 10));`,
      `db.query("${WHERE}" + -g);`,
      `db.query("${WHERE}" + 5 + " AND y = " + true + " AND z = " + 10n + false);`,
      `db.query("${WHERE}" + e);`,
      `db.query("${WHERE}" + g);`,
      `db.query("${WHERE}" + h);`,
      `db.query("${WHERE}" + i);`,
      `db.query("${WHERE}" + !g);`,
      `db.query("${WHERE}" + read(e));`,
      `db.query("${WHERE}" + f);`,
      "}",
    ]);

    expect(injection).toEqual([10, 11, 12, 13, 14, 15, 16]);
  });

  it("asks the type checker when there is one", async () => {
    const lines = await linesOf(
      "no-sql-injection",
      [
        "declare const db: { query(sql: string): void };",
        "declare const n: number, b: number | boolean, m: string | number, y: any, u: unknown;",
        `db.query("${WHERE}" + n);`,
        `db.query("${WHERE}" + b);`,
        `db.query("${WHERE}" + m);`,
        `db.query("${WHERE}" + y);`,
        `db.query("${WHERE}" + u);`,
      ].join("\n"),
    );

    expect(lines).toEqual([5, 6, 7]);
  });

  it("tells values from fragments and from text that is not SQL", async () => {
    const { injection, review } = await sqlOf([
      "db.query(`SELECT a FROM t WHERE x = '${v}'`);",
      "db.query(`SELECT a FROM t WHERE x IN (${v})`);",
      "db.query(`SELECT a FROM ${v} WHERE x = ${v}`);",
      "db.query(`SELECT a FROM ${v}`);",
      "db.query(`  ${v} SELECT a FROM t`);",
      "db.query(`hello ${v}`);",
      "db.query('');",
      "db.query();",
      "db.find(`SELECT a FROM ${v}`);",
      "calls[0](`SELECT a FROM ${v}`);",
      "query(`SELECT a FROM ${v}`);",
    ]);

    expect(injection).toEqual([1, 2, 3]);
    expect(review).toEqual([4, 11]);
  });
});

describe("SQL followed to its definitions", () => {
  it("joins the elements of arrays", async () => {
    const { injection, review } = await sqlOf([
      "db.query(['SELECT a', 'FROM t WHERE x =', v].join(' '));",
      "db.query(['SELECT a FROM t', v].join());",
      "db.query(['SELECT a FROM t', ...v].join(' '));",
      "db.query(['SELECT a FROM t WHERE x =', v].join(separator));",
      "db.query(list.join(' '));",
      "const parts = ['SELECT a FROM t WHERE x ='];",
      "parts.unshift('');",
      "others.push(v);",
      "parts.push(v);",
      "db.query(parts.join(' '));",
      "const [first] = ['SELECT a FROM t WHERE x ='];",
      "db.query([first, v].join(' '));",
      "db.query(['a', v].join(' ', 2));",
    ]);

    expect(injection).toEqual([1, 4, 10]);
    expect(review).toEqual([2, 3]);
  });

  it("reads the properties of const object literals", async () => {
    const { injection } = await sqlOf([
      `const byConst = { 'other': 1, sql: "${WHERE}" + v };`,
      `let byLet = { sql: "${WHERE}" + v };`,
      "const called = load();",
      "db.query(byConst.sql);",
      "db.query(byConst.missing);",
      "db.query(byLet.sql);",
      "db.query(called.sql);",
      "db.query(unknown.sql);",
      "db.query(a.b.sql);",
    ]);

    expect(injection).toEqual([4]);
  });

  it("puts reassignments and appends together", async () => {
    const { injection, review } = await sqlOf([
      "let late;",
      `late = "${WHERE}" + v;`,
      "db.query(late);",
      "let only;",
      "only += 'SELECT a FROM t ' + v;",
      "db.query(only);",
      "let loop = loop;",
      "db.query(loop);",
      "var several = 'SELECT 1';",
      "several = `SELECT a FROM ${v}`;",
      "several -= 1;",
      "db.query(several);",
      "for (const sql of list) db.query(sql);",
      "const { sql } = v;",
      "db.query(sql);",
    ]);

    expect(injection).toEqual([3]);
    expect(review).toEqual([6, 12]);
  });

  it("gives up on long chains and on many ways to build a statement", async () => {
    const chain = Array.from({ length: 9 }, (_, i) => `const s${i + 1} = s${i};`);
    const branches = Array.from({ length: 6 }, (_, i) => `let b${i} = 'a'; b${i} = 'b'; b${i} = 'c';`);
    const { injection } = await sqlOf([
      `const s0 = "${WHERE}" + v;`,
      ...chain,
      "db.query(s3);",
      "db.query(s9);",
      ...branches,
      "db.query('SELECT ' + b0 + b1 + b2 + b3 + b4 + b5 + ' FROM t WHERE x = ' + v);",
    ]);

    expect(injection).toEqual([11, 19]);
  });

  it("says where the statement was built", async () => {
    const code = [`const sql = "${WHERE}" + v;`, "db.query(sql);", `db.query("${WHERE}" + v);`].join("\n");
    const { issues } = await analyzeSnippet(code, { typeCheck: false });
    const messages = issues.filter((i) => i.ruleId === "typescript:no-sql-injection").map((i) => i.message);

    expect(messages[0]).toContain("(the SQL is built from line 1)");
    expect(messages[1]).not.toContain("built from");
  });
});

describe("names resolved without type information", () => {
  /** Whether the name `sql`, used inside `code` as `db.query(sql)`, is taken for the unsafe outer constant. */
  const usesOuter = async (code: string) =>
    (await inLines("no-sql-injection", [`const sql = "${WHERE}" + v;`, code])).length > 0;

  it.each([
    ["a parameter", "function f(sql) { db.query(sql); }"],
    ["a destructured parameter", "function f({ a: [, sql] }) { db.query(sql); }"],
    ["a hoisted var", "function f() { db.query(sql); if (v) { var sql = 1; } }"],
    ["a loop variable", "for (const sql of list) { db.query(sql); }"],
    ["a counter", "for (let i = 0, sql = 1; ; ) { db.query(sql); }"],
    ["a caught error", "try {} catch (sql) { db.query(sql); }"],
    ["a destructured error", "try {} catch ({ sql }) { db.query(sql); }"],
    ["a variable of a switch", "switch (v) { case 1: const sql = 1; default: db.query(sql); }"],
    ["a local function", "{ function sql() {} db.query(sql); }"],
    ["a local class", "{ class sql {} db.query(sql); }"],
    ["a local enum", "{ enum sql {} db.query(sql); }"],
    ["the name of a function expression", "(function sql() { db.query(sql); });"],
    ["a variable of a namespace", "namespace N { const sql = 1; db.query(sql); }"],
  ])("finds %s first", async (_name, code) => {
    expect(await usesOuter(code)).toBe(false);
  });

  it.each([
    ["other parameters", "function f({ a, b: [, c] }, ...rest) { db.query(sql); }"],
    ["a var of a nested function", "function f() { function g() { var sql = 1; } db.query(sql); }"],
    ["other loop variables", "for (const other of list) { db.query(sql); }"],
    ["a loop without a declaration", "for (i = 0; ; ) { db.query(sql); }"],
    ["a var of a loop", "for (var other of list) { db.query(sql); }"],
    ["a catch without a variable", "try {} catch { db.query(sql); }"],
    ["another caught error", "try {} catch (e) { db.query(sql); }"],
    ["other cases", "switch (v) { case 1: const a = 1; default: db.query(sql); }"],
    ["other declarations", "{ const a = 1; function b() {} class C {} db.query(sql); }"],
    ["other function names", "(function g() { db.query(sql); });"],
  ])("goes on past %s", async (_name, code) => {
    expect(await usesOuter(code)).toBe(true);
  });

  it.each([
    ["a default import", 'import sql from "m";'],
    ["a namespace import", 'import * as sql from "m";'],
    ["a named import", 'import { a, b as sql } from "m";'],
  ])("knows that %s is not a variable", async (_name, code) => {
    expect(await inLines("no-sql-injection", [code, 'import x, { y } from "n";', "db.query(sql);"])).toEqual([]);
  });
});
