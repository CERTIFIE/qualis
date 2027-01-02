import { readFileSync } from "node:fs";
import { builtinModules } from "node:module";
import path from "node:path";
import ts from "typescript";

/** An import or an export of a file that loads another file of the project when the program runs. */
interface Dependency {
  target: string;
  specifier: ts.Expression;
}

/** Some files that import each other, in the order in which they do. */
export interface Cycle {
  /** What the first file imports to start the cycle. */
  specifier: ts.Expression;
  files: string[];
}

const DEPENDENCIES = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"] as const;

/** What a `package.json` says: its own name and the packages it asks for. */
interface Manifest {
  names: ReadonlySet<string>;
}

/** Whether an import is only for types: nothing of it stays in the program. */
function isTypeOnly(statement: ts.ImportDeclaration | ts.ExportDeclaration): boolean {
  if (ts.isExportDeclaration(statement)) {
    return statement.isTypeOnly;
  }

  const clause = statement.importClause;
  const names = clause?.namedBindings && ts.isNamedImports(clause.namedBindings) ? clause.namedBindings.elements : [];

  return (
    clause?.phaseModifier === ts.SyntaxKind.TypeKeyword ||
    (!clause?.name && names.length > 0 && names.every((name) => name.isTypeOnly))
  );
}

/** The module that a statement loads when the program runs. */
function loadedModule(statement: ts.Statement): ts.Expression | undefined {
  const isImport = ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement);

  return isImport && !isTypeOnly(statement) ? statement.moduleSpecifier : undefined;
}

/** What the rules know about the project besides the file they look at. Each answer is found the first time it is asked. */
export class ProjectFacts {
  private static readonly BUILTIN = new Set(builtinModules);

  private cycles: ReadonlyMap<string, Cycle> | undefined;
  private readonly manifests = new Map<string, Manifest | undefined>();
  private readonly aliases = new Map<string, readonly string[]>();

  constructor(
    private readonly files: readonly string[],
    private readonly program: ts.Program | undefined,
  ) {}

  /** The cycle that a file starts; each group of files that import each other has one, in its first file by name. */
  cycleFrom(file: string): Cycle | undefined {
    this.cycles ??= this.findCycles();

    return this.cycles.get(file);
  }

  /**
   * Whether the closest `package.json` files name a package, or its types. Undefined when there is none, so nothing
   * can be said.
   */
  declares(file: string, name: string): boolean | undefined {
    const manifests = this.manifestsAround(path.dirname(file));
    const types = `@types/${name.replace(/^@([^/]+)\//, "$1__")}`;

    return manifests.length === 0
      ? undefined
      : manifests.some(({ names }) => names.has(name) || names.has(types)) || ProjectFacts.BUILTIN.has(name);
  }

  /** Whether a path of the closest `tsconfig.json`, or of the one of the project, can be what an import of a file names. */
  isAlias(file: string, specifier: string): boolean {
    const { paths = {} } = this.program?.getCompilerOptions() ?? {};
    const names = [...Object.keys(paths), ...this.aliasesAround(path.dirname(file))];

    return names.some((pattern) => {
      const [start = "", end] = pattern.split("*");

      return end === undefined ? specifier === start : specifier.startsWith(start) && specifier.endsWith(end);
    });
  }

  /** The names in the `paths` of the closest `tsconfig.json`, with those of the files it extends. */
  private aliasesAround(directory: string): readonly string[] {
    const known = this.aliases.get(directory);

    if (known) {
      return known;
    }

    const config = ts.findConfigFile(directory, (file) => ts.sys.fileExists(file));
    const read = config === undefined ? undefined : ts.readConfigFile(config, (file) => ts.sys.readFile(file));
    // Without files: to look for those of the configuration takes long, and only its options matter.
    const host = { ...ts.sys, readDirectory: () => [] };
    const options =
      config && read?.config ? ts.parseJsonConfigFileContent(read.config, host, path.dirname(config)).options : {};
    const found = Object.keys(options.paths ?? {});

    this.aliases.set(directory, found);

    return found;
  }

  private manifestsAround(directory: string): Manifest[] {
    const parent = path.dirname(directory);
    const own = this.manifestIn(directory);

    return [...(own ? [own] : []), ...(parent === directory ? [] : this.manifestsAround(parent))];
  }

  private manifestIn(directory: string): Manifest | undefined {
    if (!this.manifests.has(directory)) {
      this.manifests.set(directory, ProjectFacts.readManifest(path.join(directory, "package.json")));
    }

    return this.manifests.get(directory);
  }

  private static readManifest(file: string): Manifest | undefined {
    try {
      const content = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown> | null;
      const own = typeof content?.["name"] === "string" ? [content["name"]] : [];
      const listed = DEPENDENCIES.flatMap((key) => Object.keys(content?.[key] ?? {}));

      return { names: new Set([...own, ...listed]) };
    } catch {
      return undefined;
    }
  }

  private findCycles(): Map<string, Cycle> {
    const graph = this.readGraph();
    const cycles = new Map<string, Cycle>();
    const done = new Set<string>();

    for (const file of [...graph.keys()].sort()) {
      const cycle = done.has(file) ? undefined : ProjectFacts.shortestCycle(file, graph);

      if (cycle) {
        cycles.set(file, cycle);
        // The other files of the group are in the same tangle: one issue is enough.
        ProjectFacts.groupOf(file, graph).forEach((member) => done.add(member));
      }
    }

    return cycles;
  }

  /** The files of the project with those they import. */
  private readGraph(): Map<string, Dependency[]> {
    const graph = new Map<string, Dependency[]>();
    const checker = this.program?.getTypeChecker();
    const sources = this.files.flatMap((file) => this.program?.getSourceFile(file) ?? []);
    const names = new Map(sources.map((source, i) => [source, this.files[i] ?? source.fileName]));

    for (const [source, name] of names) {
      const dependencies = source.statements.flatMap((statement): Dependency[] => {
        const specifier = loadedModule(statement);
        const declaration = specifier && checker?.getSymbolAtLocation(specifier)?.valueDeclaration;
        const target = declaration && ts.isSourceFile(declaration) ? names.get(declaration) : undefined;

        return specifier && target !== undefined ? [{ target, specifier }] : [];
      });

      graph.set(name, dependencies);
    }

    return graph;
  }

  /** The shortest way from a file back to itself. */
  private static shortestCycle(start: string, graph: ReadonlyMap<string, Dependency[]>): Cycle | undefined {
    const seen = new Set<string>();
    let paths = (graph.get(start) ?? []).map(({ target, specifier }) => ({ specifier, files: [start, target] }));

    while (paths.length > 0) {
      const closed = paths.find(({ files }) => files.at(-1) === start);

      if (closed) {
        return closed;
      }

      paths = paths.flatMap(({ specifier, files }) => {
        const last = files.at(-1) ?? start;

        if (seen.has(last)) {
          return [];
        }

        seen.add(last);

        return (graph.get(last) ?? []).map(({ target }) => ({ specifier, files: [...files, target] }));
      });
    }

    return undefined;
  }

  /** The files that a file reaches and that reach it. */
  private static groupOf(file: string, graph: ReadonlyMap<string, Dependency[]>): string[] {
    const reverse = new Map<string, Dependency[]>();

    for (const [name, dependencies] of graph) {
      for (const { target, specifier } of dependencies) {
        reverse.set(target, [...(reverse.get(target) ?? []), { target: name, specifier }]);
      }
    }

    const before = ProjectFacts.reachable(file, reverse);

    return [...ProjectFacts.reachable(file, graph)].filter((member) => before.has(member));
  }

  private static reachable(start: string, graph: ReadonlyMap<string, Dependency[]>): Set<string> {
    const found = new Set([start]);

    // A Set also visits what is added to it on the way.
    for (const file of found) {
      graph.get(file)?.forEach(({ target }) => found.add(target));
    }

    return found;
  }
}
