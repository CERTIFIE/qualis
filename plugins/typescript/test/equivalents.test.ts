import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { RULES } from "../src/index.js";

// The ESLint packages are dependencies of the ESLint rule pack and of the repository's own lint, not of this plugin.
const fromEslintPack = createRequire(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../eslint/package.json"),
);

/** The rules a plugin prefix stands for, from the installed packages. */
function installedRules(): Map<string, Set<string>> {
  const { builtinRules } = fromEslintPack("eslint/use-at-your-own-risk") as { builtinRules: Map<string, unknown> };
  const tseslint = fromEslintPack("typescript-eslint") as { plugin: { rules: Record<string, unknown> } };

  return new Map([
    ["", new Set(builtinRules.keys())],
    ["@typescript-eslint/", new Set(Object.keys(tseslint.plugin.rules))],
  ]);
}

describe("equivalent rules of other linters", () => {
  const definitions = RULES.map((r) => r.definition);

  it("name only ESLint rules", () => {
    expect(definitions.flatMap((d) => Object.keys(d.equivalents ?? {})).filter((k) => k !== "eslint")).toEqual([]);
  });

  it("name rules that exist in ESLint and typescript-eslint", () => {
    const installed = installedRules();
    const missing = definitions.flatMap((d) =>
      (d.equivalents?.["eslint"] ?? [])
        .filter((name) => !name.startsWith("react/"))
        .filter((name) => {
          const prefix = [...installed.keys()].find((p) => p !== "" && name.startsWith(p)) ?? "";

          return !installed.get(prefix)?.has(name.slice(prefix.length));
        })
        .map((name) => `${d.id}: ${name}`),
    );

    expect(missing).toEqual([]);
  });

  it("cover the rules that have a counterpart in ESLint or typescript-eslint", () => {
    const without = definitions.filter((d) => !d.equivalents).map((d) => d.id);

    expect(without).toEqual([
      "typescript:no-os-command-injection",
      "typescript:no-tls-verification-disabled",
      "typescript:no-weak-hash",
      "typescript:no-weak-cipher",
      "typescript:no-hardcoded-credentials",
      "typescript:no-sql-injection",
      "typescript:dynamic-sql-review",
      "typescript:no-unsafe-html-sink",
      "typescript:identical-operands",
      "typescript:boundary-comparison",
      "typescript:float-equality",
      "typescript:duplicate-branches",
      "typescript:wrong-loop-counter",
      "typescript:ignored-result",
      "typescript:unread-collection",
      "typescript:overwritten-parameter",
      "typescript:swapped-arguments",
      "typescript:unstopped-timer",
      "typescript:cognitive-complexity",
      "typescript:commented-out-code",
    ]);
  });
});
