import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { CompilerOptionsLookup } from "../src/compiler-options.js";
import { findMissingDependencies } from "../src/dependencies.js";
import { writeProject } from "./project.js";

const IMPORTER = "src/a.ts";

/** What is missing in a project, looking at the imports of `src/a.ts`; `types: []` keeps Node.js out of it. */
function missingIn(files: Record<string, string>, options: ts.CompilerOptions = { types: [] }) {
  const root = writeProject(files);

  return findMissingDependencies(root, [path.join(root, IMPORTER)], () => options);
}

const importing = (...specifiers: string[]) => ({
  [IMPORTER]: specifiers.map((specifier) => `import "${specifier}";`).join("\n"),
});

describe("packages the type checker cannot find", () => {
  it("names them once each, without the path inside them", () => {
    const { packages } = missingIn(importing("zod", "zod/v4", "@scope/name/sub", "@scope/name"));

    expect(packages).toEqual(["@scope/name", "zod"]);
  });

  it("leaves out what is not a package", () => {
    const { packages } = missingIn(importing("./b", "../b", "/b", "#b", "virtual:b", "not a name", "@scope"));

    expect(packages).toEqual([]);
  });

  it("finds a package or its types in the folders above, as Node.js does", () => {
    const { packages } = missingIn({
      ...importing("plain", "typed", "@scope/typed", "missing"),
      "node_modules/plain/package.json": "{}",
      "node_modules/@types/typed/package.json": "{}",
      "src/node_modules/@types/scope__typed/package.json": "{}",
    });

    expect(packages).toEqual(["missing"]);
  });

  it("follows the paths of the compiler options", () => {
    const files = { ...importing("lib/b", "other/b"), "lib/b.ts": "export {};" };
    const root = writeProject(files);
    const options = { types: [], paths: { "lib/*": [path.join(root, "lib/*")] } };

    expect(findMissingDependencies(root, [path.join(root, IMPORTER)], () => options).packages).toEqual(["other"]);
  });

  it("skips the files it cannot read", () => {
    const root = writeProject({});

    expect(findMissingDependencies(root, [path.join(root, "gone.ts")], () => ({}))).toEqual({
      packages: [],
      types: [],
    });
  });
});

describe("type packages that are missing", () => {
  const NODE_TYPES = { "node_modules/@types/node/index.d.ts": "", "node_modules/@types/node/package.json": "{}" };

  it("are those named in the compiler options", () => {
    const files = { ...importing(), "node_modules/@types/jest/index.d.ts": "" };

    expect(missingIn(files, { types: ["jest", "mocha"] }).types).toEqual(["@types/mocha"]);
  });

  it.each([
    ["a module with its prefix", 'import "node:fs";'],
    ["a module without it", 'import "fs";'],
    ["a global", "process.exit(1);"],
  ])("are the ones of Node.js for code that uses %s", (_name, code) => {
    expect(missingIn({ [IMPORTER]: code }, {}).types).toEqual(["@types/node"]);
    expect(missingIn({ [IMPORTER]: code, ...NODE_TYPES }, {}).types).toEqual([]);
    expect(missingIn({ [IMPORTER]: code, ...NODE_TYPES }, { types: ["node"] }).types).toEqual([]);
    expect(missingIn({ [IMPORTER]: code, ...NODE_TYPES }, { types: [] }).types).toEqual(["@types/node"]);
  });
});

const projectCompilerOptions = (root: string) => new CompilerOptionsLookup(root).of(path.join(root, IMPORTER));

describe("compiler options of the project", () => {
  it("are empty without a tsconfig.json that can be read", () => {
    expect(projectCompilerOptions(writeProject({}))).toEqual({});
    expect(projectCompilerOptions(writeProject({ "tsconfig.json": "{ not json" }))).toEqual({});
  });

  it("are read from tsconfig.json", () => {
    const root = writeProject({ "tsconfig.json": '{ "compilerOptions": { "strict": true } }' });

    expect(projectCompilerOptions(root)).toMatchObject({ strict: true });
  });
});

describe("a project with a tsconfig.json in its folders", () => {
  /** The packages missing for files that import `@app/x` (an alias of app/) and `zod` (not installed). */
  const missingWith = (files: Record<string, string>, ...importers: string[]) => {
    const root = writeProject({
      "app/lib/x.ts": "export {};",
      ...Object.fromEntries(importers.map((file) => [file, 'import "@app/x";\nimport "zod";\n'])),
      ...files,
    });
    const lookup = new CompilerOptionsLookup(root);
    const absolute = importers.map((file) => path.join(root, file));

    return findMissingDependencies(root, absolute, (file) => lookup.of(file)).packages;
  };
  const ALIAS = '{ "compilerOptions": { "types": [], "paths": { "@app/*": ["./lib/*"] } } }';

  it("follows the paths of the nearest one, and still names the packages that are missing", () => {
    const files = { "tsconfig.json": '{ "files": [] }', "app/tsconfig.json": ALIAS };

    expect(missingWith(files, "app/a.ts")).toEqual(["zod"]);
    expect(missingWith(files, "app/a.ts", "other/b.ts")).toEqual(["@app/x", "zod"]);
  });

  it("follows the paths of what it extends", () => {
    const files = { "app/tsconfig.json": '{ "extends": "./base.json" }', "app/base.json": ALIAS };

    expect(missingWith(files, "app/src/a.ts")).toEqual(["zod"]);
  });

  it("follows the project that contains the file among its references, also in a circle", () => {
    const files = {
      "app/tsconfig.json":
        '{ "files": [], "references": [{ "path": "./tsconfig.node.json" }, { "path": "./tsconfig.app.json" }] }',
      "app/tsconfig.node.json": '{ "files": ["vite.config.ts"], "references": [{ "path": "." }] }',
      "app/vite.config.ts": "",
      "app/tsconfig.app.json": ALIAS,
    };

    expect(missingWith(files, "app/src/a.ts")).toEqual(["zod"]);
  });

  it("goes on to the folder above when the nearest one leaves the file out", () => {
    const files = { "app/tsconfig.json": ALIAS, "app/src/tsconfig.json": '{ "files": [] }' };

    expect(missingWith(files, "app/src/a.ts")).toEqual(["zod"]);
  });
});
