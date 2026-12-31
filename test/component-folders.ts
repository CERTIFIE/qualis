import { globSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

// The folders of the components (CLAUDE.md, "The web UI"): what a component uses alone is in its own folder.

const root = path.resolve(import.meta.dirname, "..");

/** The files the rules apply to: the components of the documentation and of the web UI, with what they share. */
const SOURCES = globSync(
  ["docs/{components,lib,types,website}/**/*.{ts,tsx}", "packages/ui/{app,components,lib,types}/**/*.{ts,tsx}"],
  { cwd: root },
)
  .map((file) => file.split(path.sep).join("/"))
  .filter((file) => !file.endsWith(".d.ts"))
  .sort((a, b) => a.localeCompare(b, "en"));

/** The files that may use them. */
const IMPORTERS = globSync(["docs/**/*.{ts,tsx}", "packages/ui/{app,components,lib,types}/**/*.{ts,tsx}"], {
  cwd: root,
  exclude: ["**/node_modules/**", "**/test/**", "docs/{site,examples}/**"],
}).map((file) => file.split(path.sep).join("/"));

/** Files another tool names: the pages and routes of Next.js, and the two entry points of the website. */
const NAMED_BY_A_TOOL = /\/app\/(.*\/)?(page|layout|not-found|route)\.tsx?$|^docs\/website\/(client|render)\.tsx$/;
/** What the folder of a component may hold besides index.tsx. */
const SUPPORT = ["components", "types", "lib"];
const MAX_NESTING = 2;

const isComponentName = (name: string) => /^[A-Z][A-Za-z0-9]*$/.test(name);

/** The folders of the components a file is in, outermost first. */
export function componentFolders(file: string): string[] {
  const parts = path.posix.dirname(file).split("/");

  return parts.flatMap((part, i) => (isComponentName(part) ? [parts.slice(0, i + 1).join("/")] : []));
}

const parse = (file: string) =>
  ts.createSourceFile(file, readFileSync(path.join(root, file), "utf8"), ts.ScriptTarget.Latest);

/** The file of SOURCES an import names; undefined for a package. */
function resolved(from: string, specifier: string): string | undefined {
  const base = specifier.startsWith(".")
    ? path.posix.join(path.posix.dirname(from), specifier)
    : specifier.replace(/^@docs\//, "docs/").replace(/^@\//, "packages/ui/");

  return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.tsx`].find((file) => SOURCES.includes(file));
}

/** The files of SOURCES a file imports. */
function importsOf(file: string): string[] {
  return parse(file).statements.flatMap((s) => {
    const from = ts.isImportDeclaration(s) || ts.isExportDeclaration(s) ? s.moduleSpecifier : undefined;

    return from && ts.isStringLiteral(from) ? (resolved(file, from.text) ?? []) : [];
  });
}

/** Whether an import enters the folder of a component the importing file is not in, other than by its index.tsx. */
export function entersComponent(from: string, target: string): boolean {
  const [entered, ...deeper] = componentFolders(target).filter((folder) => !from.startsWith(`${folder}/`));

  return entered !== undefined && (deeper.length > 0 || target !== `${entered}/index.tsx`);
}

/** Whether a component file, or one named by a tool, is in no folder for support files; or a support file is in one. */
function placeProblems(file: string): string[] {
  const name = path.posix.basename(file).replace(/\.tsx?$/, "");
  const folder = path.posix.basename(path.posix.dirname(file));

  if (NAMED_BY_A_TOOL.test(file)) {
    return [];
  }

  if (file.endsWith(".tsx") && (isComponentName(name) || (name === "index" && isComponentName(folder)))) {
    return ["types", "lib"].includes(folder) ? [`a component in ${folder}/`] : [];
  }

  // Inside lib/ a module may have a folder of its own, such as packages/ui/lib/projects.
  return /\/(types|lib)\//.test(file) ? contentProblems(file, folder) : ["a support file outside types/ and lib/"];
}

/** types/ holds only types, and lib/ holds code. */
function contentProblems(file: string, folder: string): string[] {
  const declared = parse(file).statements.filter((s) => !ts.isImportDeclaration(s));
  const isTypes = declared.every((s) => ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s));

  if (declared.every((s) => ts.isExportDeclaration(s))) {
    return ["an empty file, or one of re-exports only"];
  }

  if (folder === "types" && !isTypes) {
    return ["code in types/"];
  }

  return folder === "lib" && isTypes ? ["only types in lib/"] : [];
}

/** What breaks the shape of the folder of a component: its index.tsx, and support files that justify the folder. */
function folderProblems(folder: string): string[] {
  const entries = readdirSync(path.join(root, folder));
  const others = entries.filter((e) => e !== "index.tsx" && !SUPPORT.includes(e));

  return [
    ...(entries.includes("index.tsx") ? [] : ["no index.tsx"]),
    ...(entries.some((e) => SUPPORT.includes(e)) ? [] : ["no support files: the component is a single .tsx file"]),
    ...(others.length > 0 ? [`${others.join(", ")} next to index.tsx`] : []),
  ];
}

/** The component every user of a support file belongs to, when it is one that the file is not in. */
function onlyOwner(file: string, users: readonly string[]): string | undefined {
  const [first, ...others] = users;
  const area = path.posix.dirname(path.posix.dirname(file));
  const ownFolders = componentFolders(file);

  // Only next to the file: what an area shares stays there, whoever uses it from another area.
  return componentsOf(first)
    .filter((c) => c.startsWith(`${area}/`) && !ownFolders.includes(c))
    .find((component) => others.every((user) => componentsOf(user).includes(component)));
}

/** The components a file is part of, by their folder or by their file without extension. */
function componentsOf(file: string | undefined): string[] {
  if (file === undefined) {
    return [];
  }

  const own = file.replace(/\.tsx$/, "");

  return [...componentFolders(file), ...(isComponentName(path.posix.basename(own)) ? [own] : [])];
}

/** The files that import each file of SOURCES. */
function usersOfSources(): Map<string, string[]> {
  const users = new Map<string, string[]>();

  for (const file of IMPORTERS) {
    for (const target of importsOf(file)) {
      users.set(target, [...(users.get(target) ?? []), file]);
    }
  }

  return users;
}

/** What breaks the rules in the place of a file. */
function fileProblems(file: string, users: readonly string[]): string[] {
  const isSupport = /\/(types|lib)\/[^/]+$/.test(file);
  const nesting = componentFolders(file).length - (path.posix.basename(file) === "index.tsx" ? 1 : 0);
  const owner = isSupport ? onlyOwner(file, users) : undefined;

  return [
    ...placeProblems(file),
    ...(!isSupport && nesting > MAX_NESTING ? [`nested in ${nesting} components (max ${MAX_NESTING})`] : []),
    ...(owner ? [`used only by ${owner}: it belongs in its folder`] : []),
    ...users.filter((user) => entersComponent(user, file)).map((user) => `inside a component, imported by ${user}`),
  ];
}

/** The files and folders that break the rules, with why. */
export function misplaced(): Map<string, string[]> {
  const users = usersOfSources();
  const files = SOURCES.map((file): [string, string[]] => [file, fileProblems(file, users.get(file) ?? [])]);
  const folders = [...new Set(SOURCES.flatMap(componentFolders))].map((folder): [string, string[]] => [
    folder,
    folderProblems(folder),
  ]);

  return new Map([...files, ...folders].filter(([, problems]) => problems.length > 0));
}
