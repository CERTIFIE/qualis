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

  const parts = specifier.split("/");
  const name = specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0]!;

  return /^(?:@[\w.-]+\/)?[\w.-]+$/.test(name) ? name : undefined;
}

/** True when a `node_modules` folder of `fromDir` or one of its parents contains the package (as Node.js looks it up). */
function isInstalled(name: string, fromDir: string): boolean {
  for (let dir = fromDir; ; ) {
    if (existsSync(path.join(dir, "node_modules", name))) {
      return true;
    }

    const up = path.dirname(dir);

    if (up === dir) {
      return false;
    }

    dir = up;
  }
}

/**
 * Finds the dependencies the TypeScript type checker cannot see. Without them, imported values are typed `any`
 * and type-aware rules about `any` (`no-unsafe-*`) report clean code. Reads only the import list of each file
 * (no parse, no type-check), so it is cheap.
 */
export function findMissingDependencies(baseDir: string, files: string[], options: ts.CompilerOptions): MissingDependencies {
  // Type roots default to node_modules/@types of the current directory: look them up from the project instead.
  const host: ts.ModuleResolutionHost = { ...ts.sys, getCurrentDirectory: () => baseDir };
  const packages = new Set<string>();
  const checked = new Map<string, boolean>();
  let usesNode = false;

  for (const file of files) {
    let content: string;

    try {
      content = readFileSync(file, "utf8");
    } catch {
      continue;
    }

    if (!usesNode && NODE_GLOBALS.test(content)) {
      usesNode = true;
    }

    const info = ts.preProcessFile(content, true, true);

    for (const { fileName: specifier } of info.importedFiles) {
      if (specifier.startsWith("node:") || BUILTINS.has(specifier)) {
        usesNode = true;
        continue;
      }

      const name = packageName(specifier);

      if (!name || packages.has(name)) {
        continue;
      }

      const key = `${path.dirname(file)}\0${specifier}`;
      let found = checked.get(key);

      if (found === undefined) {
        found =
          ts.resolveModuleName(specifier, file, options, host).resolvedModule !== undefined ||
          isInstalled(name, path.dirname(file)) ||
          isInstalled(`@types/${name.replace(/^@([^/]+)\//, "$1__")}`, path.dirname(file));
        checked.set(key, found);
      }

      if (!found) {
        packages.add(name);
      }
    }
  }

  const types = new Set<string>();
  const containing = path.join(baseDir, "__qualis__.ts");
  const typeResolves = (name: string) => ts.resolveTypeReferenceDirective(name, containing, options, host).resolvedTypeReferenceDirective !== undefined;

  for (const name of options.types ?? []) {
    if (!typeResolves(name)) {
      types.add(`@types/${name}`);
    }
  }

  // Node.js code needs the Node.js types: missing, or left out by an explicit `types` list.
  const nodeTypes = (options.types === undefined || options.types.includes("node")) && typeResolves("node");

  if (usesNode && !nodeTypes) {
    types.add("@types/node");
  }

  return { packages: [...packages].sort(), types: [...types].sort() };
}

/** Compiler options of the project's tsconfig.json (empty without one). */
export function projectCompilerOptions(baseDir: string): ts.CompilerOptions {
  const configPath = path.join(baseDir, "tsconfig.json");

  if (!existsSync(configPath)) {
    return {};
  }

  const read = ts.readConfigFile(configPath, (file) => ts.sys.readFile(file));

  if (read.error) {
    return {};
  }

  return ts.parseJsonConfigFileContent(read.config, ts.sys, baseDir).options;
}
