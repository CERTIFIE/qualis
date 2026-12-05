import { describe, expect, it } from "vitest";
import { analyzeSnippet } from "./helpers.js";

describe("SQL rules", () => {

  describe.each([true, false])("SQL data flow and value types (type information: %s)", (typeCheck) => {
    const sqlIssues = async (code: string) =>
      (await analyzeSnippet(code, { typeCheck })).issues.filter((i) => i.ruleId.includes("sql")).map((i) => `${i.range.startLine}:${i.ruleId}`);

    it("follows SQL built in a const of the same function", async () => {
      const code = [
        "declare const db: { query(sql: string): unknown };",
        "export function find(name: string) {",
        "  const sql = \"SELECT * FROM users WHERE name = '\" + name + \"'\";",
        "  return db.query(sql);",
        "}",
        "export function order(column: string) {",
        "  const sql = `SELECT * FROM users ORDER BY ${column}`;",
        "  return db.query(sql);",
        "}",
        "export function fixed() {",
        "  const sql = \"SELECT * FROM users\";",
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
        "  if (admin) sql = \"SELECT * FROM users WHERE name = '\" + name + \"'\";",
        "  return db.query(sql);",
        "}",
        "export function appended(name: string) {",
        "  let sql = 'SELECT * FROM users WHERE 1 = 1';",
        "  sql += \" AND name = '\" + name + \"'\";",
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
        "  function run() { return db.query(QUERY + name + \"'\"); }",
        "}",
        "const QUERY = \"SELECT * FROM users WHERE name = '\";",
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
});
