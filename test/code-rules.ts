import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

// The rules of CLAUDE.md that no linter checks.

const root = path.resolve(import.meta.dirname, "..");

/**
 * The files the rule "one class or interface per file" applies to: the code of core, the CLI, the languages and the web UI. Left out:
 * the public API of plugin-api and the plugins already written, the types of the open format (schema), the tests,
 * the configuration files, the route files Next.js names (route.ts, proxy.ts) and the .mjs scripts.
 */
const SOURCES = globSync(
  ["packages/{core,cli,i18n}/src/**/*.{ts,tsx}", "packages/ui/{app,components,lib,types}/**/*.{ts,tsx}"],
  {
    cwd: root,
  },
).filter((file) => {
  const name = path.basename(file);

  return !name.endsWith(".d.ts") && name !== "route.ts" && !name.endsWith(".config.ts");
});

const parse = (file: string) =>
  ts.createSourceFile(
    file,
    readFileSync(path.join(root, file), "utf8"),
    ts.ScriptTarget.Latest,
    false,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  ).statements;

/** The statements that only connect files: imports and re-exports. */
const connects = (s: ts.Statement) => ts.isImportDeclaration(s) || ts.isExportDeclaration(s);

/** `RuleSet` → `rule-set`: the name a file takes from its class or interface. */
export const kebab = (name: string) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1-$2")
    .toLowerCase();

/** What breaks the rule in a .ts file: one class or interface, named like the file, with only its type aliases. */
function tsProblems(file: string): string[] {
  const statements = parse(file).filter((s) => !connects(s));

  if (statements.length === 0) {
    return [];
  } // a file of re-exports (index.ts)

  const main = statements.filter((s) => ts.isClassDeclaration(s) || ts.isInterfaceDeclaration(s));
  const mains = new Set<ts.Statement>(main);
  const others = statements.filter((s) => !mains.has(s) && !ts.isTypeAliasDeclaration(s));
  const problems: string[] = [];

  if (main.length !== 1) {
    problems.push(`${main.length} classes or interfaces instead of one`);
  }

  if (others.length > 0) {
    problems.push(`${others.length} statement(s) outside the class: functions and constants belong to it`);
  }

  const name = main[0]?.name?.text;

  if (main.length === 1 && name && kebab(name) !== path.basename(file, ".ts")) {
    problems.push(`named ${path.basename(file)}, not ${kebab(name)}.ts`);
  }

  return problems;
}

/** What breaks the rule in a .tsx file: functions only (the component and its helpers), no class or type. */
function tsxProblems(file: string): string[] {
  const declared = parse(file).filter(
    (s) => ts.isClassDeclaration(s) || ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s),
  );

  return declared.length > 0 ? [`${declared.length} class(es) or type(s): a component file holds functions only`] : [];
}

/** The files that break the rule, with why. */
export function offenders(): Map<string, string[]> {
  const found = new Map<string, string[]>();

  for (const file of SOURCES.sort()) {
    const problems = file.endsWith(".tsx") ? tsxProblems(file) : tsProblems(file);

    if (problems.length > 0) {
      found.set(file, problems);
    }
  }

  return found;
}
