import { describe, expect, it } from "vitest";
import { lint } from "./project.js";

const TSCONFIG = JSON.stringify({ compilerOptions: { strict: true, target: "es2022", lib: ["es2022", "dom"] } });

const SHAPE = "type Shape = 'circle' | 'square';\nexport function area(s: Shape) {\n";

/** A rule, code it reports and code it accepts. */
const CASES: [id: string, reported: string, accepted: string][] = [
  ["array-callback-return", "[1].map((n) => { if (n) return n; });", "[1].map((n) => { return n; });"],
  ["consistent-return", "function f(a) { if (a) return 1; }", "function f(a) { if (a) return 1; return 2; }"],
  ["no-extend-native", "Array.prototype.last = 1;", "class List extends Array { last = 1; }"],
  ["no-promise-executor-return", "new Promise((r) => r(1));", "new Promise((r) => { r(1); });"],
  ["no-template-curly-in-string", "const a = 'Hi ${name}';", "const a = `Hi ${1}`;"],
  ["no-unreachable-loop", "while (a) { f(); break; }", "while (a) { f(); }"],
  [
    "require-atomic-updates",
    "let total = 0; async function add(f) { total = total + (await f()); }",
    "let total = 0; async function add(f) { const n = await f(); total += n; }",
  ],
  ["ts-require-array-sort-compare", "export const a = [10, 9].sort();", "export const a = ['b', 'a'].sort();"],
  [
    "ts-switch-exhaustiveness-check",
    `${SHAPE}switch (s) { case 'circle': return 1; }\nreturn 0; }`,
    `${SHAPE}switch (s) { case 'circle': return 1; case 'square': return 2; } }`,
  ],
];

describe("the rules added to the recommended ones", () => {
  it.each(CASES)("%s reports the mistake and nothing else", async (id, reported, accepted) => {
    const run = async (code: string) => {
      const file = id.startsWith("ts-") ? "a.ts" : "a.js";
      const { issues } = await lint({ [file]: code, "tsconfig.json": TSCONFIG }, file, [`eslint:${id}`]);

      return issues.map((issue) => issue.ruleId);
    };

    expect(await run(reported)).toContain(`eslint:${id}`);
    expect(await run(accepted)).not.toContain(`eslint:${id}`);
  });
});
