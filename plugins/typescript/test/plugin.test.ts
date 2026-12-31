import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { LogLevel } from "@qualis/plugin-api";
import createPlugin from "../src/index.js";
import { analyzeSnippet } from "./helpers.js";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "qualis-ts-plugin-"));
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** Writes a file and analyses it with the deprecation rule, after preparing the plugin with the given options. */
async function analyzeProject(code: string, options: Record<string, unknown> = {}, content = code) {
  const file = { path: "a.ts", absolutePath: path.join(dir, "a.ts"), language: "typescript" };
  const log: [LogLevel, string][] = [];
  const plugin = createPlugin();

  writeFileSync(file.absolutePath, code);

  await plugin.prepare?.({
    baseDir: dir,
    files: [file],
    rules: [],
    options,
    log: { log: (level, message) => void log.push([level, message]) },
  });

  const analysis = await plugin.analyzeFile({
    file,
    content,
    rules: [{ id: "typescript:deprecated-api", params: {} }],
  });

  await plugin.dispose?.();

  return { lines: analysis.issues.map((i) => i.range.startLine), log };
}

const DEPRECATED = "/** @deprecated */\ndeclare const old: number;\nold;\n";
/** Resolved only with the `paths` of the project. */
const USES_PATHS = 'import { old } from "@lib/old";\nold;\n';

describe("type information", () => {
  it("is used when the content is the one on the disk", async () => {
    expect((await analyzeProject(DEPRECATED)).lines).toEqual([3]);
    expect((await analyzeProject(DEPRECATED, {}, `${DEPRECATED}\n`)).lines).toEqual([]);
    expect((await analyzeProject(DEPRECATED, { typeCheck: false })).lines).toEqual([]);
  });

  it("follows the compiler options of the project", async () => {
    mkdirSync(path.join(dir, "lib"));
    writeFileSync(path.join(dir, "lib", "old.ts"), "/** @deprecated */\nexport const old = 1;\n");
    const paths = { compilerOptions: { target: "es2022", jsx: "react-jsx", paths: { "@lib/*": ["./lib/*"] } } };

    expect((await analyzeProject(USES_PATHS)).lines).toEqual([]);

    writeFileSync(path.join(dir, "tsconfig.other.json"), JSON.stringify(paths));

    expect((await analyzeProject(USES_PATHS, { tsconfig: "tsconfig.other.json" })).lines).toEqual([2]);

    writeFileSync(path.join(dir, "tsconfig.json"), JSON.stringify(paths));

    expect((await analyzeProject(USES_PATHS)).lines).toEqual([2]);
  });

  it("knows the packages when the project does not say how imports are resolved", async () => {
    const usesPackage = 'import { old } from "lib/parts";\nold;\n';

    mkdirSync(path.join(dir, "node_modules/lib/types"), { recursive: true });
    writeFileSync(path.join(dir, "node_modules/lib/types/old.d.ts"), "/** @deprecated */\nexport const old: number;\n");

    writeFileSync(
      path.join(dir, "node_modules/lib/package.json"),
      JSON.stringify({ name: "lib", exports: { "./parts": { types: "./types/old.d.ts" } } }),
    );

    expect((await analyzeProject(usesPackage)).lines).toEqual([2]);

    // The root of a monorepo that only references its projects.
    writeFileSync(path.join(dir, "tsconfig.json"), JSON.stringify({ files: [], references: [{ path: "a" }] }));

    expect((await analyzeProject(usesPackage)).lines).toEqual([2]);

    // What the project says is kept: this resolution does not read the `exports` of a package.
    writeFileSync(path.join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { moduleResolution: "node10" } }));

    expect((await analyzeProject(usesPackage)).lines).toEqual([]);
  });

  it("is still available when tsconfig.json cannot be read", async () => {
    writeFileSync(path.join(dir, "tsconfig.json"), "{ not json");

    expect((await analyzeProject(DEPRECATED)).lines).toEqual([3]);
  });

  it("is given up with a warning when the compiler fails", async () => {
    const { lines, log } = await analyzeProject(DEPRECATED, { tsconfig: 1 });

    expect(lines).toEqual([]);
    expect(log).toHaveLength(1);
    expect(log[0]?.[0]).toBe("warning");
    expect(log[0]?.[1]).toContain("Type information unavailable, type-aware rules are skipped: ");
  });
});

describe("syntax errors", () => {
  it.each([true, false])("are reported as diagnostics, five at most (type information: %s)", async (typeCheck) => {
    const one = await analyzeSnippet("const a = ;\n", { typeCheck });
    const many = await analyzeSnippet("const = ;\n".repeat(9), { typeCheck });

    expect(one.diagnostics).toEqual([{ level: "warning", message: "Syntax error at line 1: Expression expected." }]);

    expect(many.diagnostics).toHaveLength(5);
  });

  it.each([".tsx", ".js", ".JSX", ".mts", ".vue"])("depend on the extension (%s)", async (ext) => {
    const { diagnostics } = await analyzeSnippet("const a = <p>text</p>;\n", { ext, typeCheck: false });

    expect(diagnostics?.length === 0).toBe([".tsx", ".js", ".JSX"].includes(ext));
  });
});
