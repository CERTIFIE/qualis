import { existsSync, readFileSync } from "node:fs";
import { builtinModules } from "node:module";
import path from "node:path";
import ts from "typescript";

/** Packages the type checker needs and cannot find: dependencies not installed (no `npm ci`), or missing `@types`. */
export interface MissingDependencies {
  /** Imported packages found in no `node_modules` and not resolved by the compiler options (e.g. `paths`). */
  packages: string[];
  /** Type packages that are named by `types` in tsconfig, or that Node.js code needs (`@types/node`), and are missing. */
  types: string[];
}

const BUILTINS = new Set(builtinModules);
const NODE_GLOBALS = /\b(?:process\.(?:env|argv|exit|cwd)|Buffer\.from|__dirname|__filename)\b/;

/** Package name of a bare specifier (`@scope/name/sub` → `@scope/name`), or undefined when it is not a package. */
function packageName(specifier: string): string | undefined {
  if (specifier.startsWith(".") || specifier.startsWith("/") || specifier.includes(":") || specifier.startsWith("#")) {
    return undefined;
  }

  const name = specifier
    .split("/")
    .slice(0, specifier.startsWith("@") ? 2 : 1)
    .join("/");

  return /^(?:@[\w.-]+\/)?[\w.-]+$/.test(name) ? name : undefined;
}

/** True when a `node_modules` folder of `dir` or one of its parents contains the package (as Node.js looks it up). */
function isInstalled(name: string, dir: string): boolean {
  const up = path.dirname(dir);

  return existsSync(path.join(dir, "node_modules", name)) || (up !== dir && isInstalled(name, up));
}

const isNodeModule = (specifier: string) => specifier.startsWith("node:") || BUILTINS.has(specifier);

/** The text of a file, empty when it cannot be read. */
function readText(file: string): string {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return "";
  }
}

/** Looks up packages from the files that import them, once for each folder and specifier. */
class PackageLookup {
  readonly #options: ts.CompilerOptions;
  readonly #host: ts.ModuleResolutionHost;
  readonly #found = new Map<string, boolean>();

  constructor(options: ts.CompilerOptions, host: ts.ModuleResolutionHost) {
    this.#options = options;
    this.#host = host;
  }

  finds(name: string, specifier: string, file: string): boolean {
    const dir = path.dirname(file);
    const key = `${dir}\0${specifier}`;
    const found =
      this.#found.get(key) ??
      (ts.resolveModuleName(specifier, file, this.#options, this.#host).resolvedModule !== undefined ||
        isInstalled(name, dir) ||
        isInstalled(`@types/${name.replace(/^@([^/]+)\//, "$1__")}`, dir));

    this.#found.set(key, found);

    return found;
  }
}

/** The type packages named by the compiler options, or that Node.js code needs, that cannot be found. */
function missingTypes(
  baseDir: string,
  options: ts.CompilerOptions,
  host: ts.ModuleResolutionHost,
  usesNode: boolean,
): string[] {
  const containing = path.join(baseDir, "__qualis__.ts");
  const resolves = (name: string) =>
    ts.resolveTypeReferenceDirective(name, containing, options, host).resolvedTypeReferenceDirective !== undefined;
  const missing = (options.types ?? []).filter((name) => !resolves(name)).map((name) => `@types/${name}`);

  // Node.js code needs the Node.js types: missing, or left out by an explicit `types` list.
  const hasNodeTypes = (options.types === undefined || options.types.includes("node")) && resolves("node");

  return usesNode && !hasNodeTypes ? [...missing, "@types/node"] : missing;
}

/** What the files of one TypeScript project, which share its compiler options, miss. */
function missingInProject(baseDir: string, files: string[], options: ts.CompilerOptions): MissingDependencies {
  // Type roots default to node_modules/@types of the current directory: look them up from the project instead.
  const host: ts.ModuleResolutionHost = { ...ts.sys, getCurrentDirectory: () => baseDir };
  const lookup = new PackageLookup(options, host);
  const packages = new Set<string>();
  let usesNode = false;

  for (const file of files) {
    const content = readText(file);
    const specifiers = ts.preProcessFile(content, true, true).importedFiles.map((imported) => imported.fileName);

    usesNode ||= NODE_GLOBALS.test(content) || specifiers.some(isNodeModule);

    for (const specifier of specifiers) {
      const name = isNodeModule(specifier) ? undefined : packageName(specifier);

      if (name && !packages.has(name) && !lookup.finds(name, specifier, file)) {
        packages.add(name);
      }
    }
  }

  return { packages: [...packages], types: missingTypes(baseDir, options, host, usesNode) };
}

/**
 * Finds the dependencies the TypeScript type checker cannot see. Without them, imported values are typed `any`
 * and type-aware rules about `any` (`no-unsafe-*`) report clean code. Reads only the import list of each file
 * (no parse, no type-check), so it is cheap. Each file is looked at with the compiler options `optionsOf` gives it.
 */
export function findMissingDependencies(
  baseDir: string,
  files: string[],
  optionsOf: (file: string) => ts.CompilerOptions,
): MissingDependencies {
  const projects = new Map<ts.CompilerOptions, string[]>();

  for (const file of files) {
    const options = optionsOf(file);
    const own = projects.get(options) ?? [];

    own.push(file);
    projects.set(options, own);
  }

  const found = [...projects].map(([options, own]) => {
    const { configFilePath } = options;
    const projectDir = typeof configFilePath === "string" ? path.dirname(configFilePath) : baseDir;

    return missingInProject(projectDir, own, options);
  });
  const all = (lists: string[][]) => [...new Set(lists.flat())].sort();

  return { packages: all(found.map((f) => f.packages)), types: all(found.map((f) => f.types)) };
}
