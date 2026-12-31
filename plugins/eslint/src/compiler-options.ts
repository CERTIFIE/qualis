import path from "node:path";
import ts from "typescript";

/** A tsconfig.json as TypeScript reads it, with what it extends. */
interface Project {
  options: ts.CompilerOptions;
  files: Set<string>;
  references: string[];
}

/**
 * The compiler options of each file of a project: those of the nearest `tsconfig.json` that contains it, directly or
 * through its `references`, as the TypeScript editor service finds them. A file no project contains gets those of the
 * nearest one.
 */
export class CompilerOptionsLookup {
  readonly #baseDir: string;
  readonly #projects = new Map<string, Project | undefined>();
  readonly #none: ts.CompilerOptions = {};

  constructor(baseDir: string) {
    this.#baseDir = path.resolve(baseDir);
  }

  /** The same object for the files of the same project; empty options without a tsconfig.json that can be read. */
  of(file: string): ts.CompilerOptions {
    const configs = this.#configsAbove(file);

    for (const config of configs) {
      const owner = this.#owner(config, CompilerOptionsLookup.#key(file), new Set());

      if (owner) {
        return owner.options;
      }
    }

    return configs.map((config) => this.#project(config)?.options).find((options) => options) ?? this.#none;
  }

  /** The tsconfig.json files that can contain a file, from the nearest up to the analysed folder. */
  #configsAbove(file: string): string[] {
    const configs: string[] = [];
    let dir = path.dirname(path.resolve(file));

    while (dir === this.#baseDir || dir.startsWith(this.#baseDir + path.sep)) {
      configs.push(path.join(dir, "tsconfig.json"));
      dir = path.dirname(dir);
    }

    return configs;
  }

  /** The project that contains the file: the one of the configuration, or one it references. */
  #owner(config: string, key: string, visited: Set<string>): Project | undefined {
    const project = visited.has(config) ? undefined : this.#project(config);

    visited.add(config);

    if (!project || project.files.has(key)) {
      return project;
    }

    for (const reference of project.references) {
      const owner = this.#owner(reference, key, visited);

      if (owner) {
        return owner;
      }
    }

    return undefined;
  }

  #project(config: string): Project | undefined {
    if (!this.#projects.has(config)) {
      this.#projects.set(config, CompilerOptionsLookup.#read(config));
    }

    return this.#projects.get(config);
  }

  static #read(config: string): Project | undefined {
    const read: { config?: unknown; error?: ts.Diagnostic } = ts.readConfigFile(config, (file) =>
      ts.sys.readFile(file),
    );

    if (read.error) {
      return undefined;
    }

    const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, path.dirname(config), undefined, config);

    return {
      options: parsed.options,
      files: new Set(parsed.fileNames.map((file) => CompilerOptionsLookup.#key(file))),
      references: (parsed.projectReferences ?? []).map((reference) => ts.resolveProjectReferencePath(reference)),
    };
  }

  static #key(file: string): string {
    const resolved = path.resolve(file);

    return ts.sys.useCaseSensitiveFileNames ? resolved : resolved.toLowerCase();
  }
}
