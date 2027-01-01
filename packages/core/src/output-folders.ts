import { readdirSync } from "node:fs";
import path from "node:path";
import picomatch from "picomatch";
import { GitRepository } from "./git/git-repository.js";

/**
 * Tells the sources in folders named `bin`, `build` or `coverage` from the build outputs and reports that usually have
 * these names. Such a folder holds sources when git tracks files in it, or when it is not beside the manifest of a
 * project, where the tools write. What is beside a compiled file or a coverage report is an output wherever it is.
 */
export class OutputFolders {
  /** The names that both sources and outputs have. */
  private static readonly NAMES = new Set(["bin", "build", "coverage"]);

  /** The files that make a folder the one of a project, where its tools write their outputs. */
  private static readonly isManifest = picomatch(
    [
      "package.json",
      "*.{csproj,fsproj,vbproj,vcxproj,sln,slnx}",
      "{build,settings}.gradle{,.kts}",
      "pom.xml",
      "Gemfile",
      "*.gemspec",
      "pyproject.toml",
      "setup.py",
      "composer.json",
      "go.mod",
      "Cargo.toml",
      "CMakeLists.txt",
    ],
    { dot: true },
  );

  /** The files that only a compiler, a bundler or a coverage tool writes. */
  private static readonly isGenerated = picomatch(
    [
      "*.{js,mjs,cjs,ts,mts,cts,css}.map",
      "*.tsbuildinfo",
      "*.{dll,pdb}",
      "lcov.info",
      "clover.xml",
      "*cobertura*.xml",
      "coverage-final.json",
      "block-navigation.js",
      ".resultset.json",
    ],
    { dot: true },
  );

  /** What is known of each folder, by its path relative to the project. */
  private readonly known = new Map<string, boolean>();

  private constructor(
    /** The names of the files of a folder. */
    private readonly filesOf: (folder: string) => readonly string[],
    /** The folders with files that git tracks, at any depth. */
    private readonly tracked: ReadonlySet<string>,
    /** The folders with files that git does not ignore, at any depth; null outside git. */
    private readonly versioned: ReadonlySet<string> | null,
  ) {}

  /** Reads what git knows of a project or, outside git, its folders. */
  static async of(baseDir: string): Promise<OutputFolders> {
    if (!(await GitRepository.isWorkTree(baseDir))) {
      return new OutputFolders((folder) => OutputFolders.read(path.join(baseDir, folder)), new Set(), null);
    }

    const files = await GitRepository.listFiles(baseDir);
    const names = new Map<string, string[]>();

    for (const file of files) {
      const folder = path.posix.dirname(file);
      const known = names.get(folder);

      if (known) {
        known.push(path.posix.basename(file));
      } else {
        names.set(folder, [path.posix.basename(file)]);
      }
    }

    return new OutputFolders(
      (folder) => names.get(folder) ?? [],
      OutputFolders.foldersOf(await GitRepository.trackedFiles(baseDir)),
      OutputFolders.foldersOf(files),
    );
  }

  /** True for a file in a folder of build outputs or reports. */
  has(file: string): boolean {
    return this.isOutput(path.posix.dirname(file));
  }

  private isOutput(folder: string): boolean {
    if (folder === ".") {
      return false;
    }

    const known = this.known.get(folder);

    if (known !== undefined) {
      return known;
    }

    const isOutput = this.isOutput(path.posix.dirname(folder)) || this.startsOutput(folder);

    this.known.set(folder, isOutput);

    return isOutput;
  }

  /** True for a folder that is an output although the one that holds it is not. */
  private startsOutput(folder: string): boolean {
    if (!folder.split("/").some((name) => OutputFolders.NAMES.has(name))) {
      return false;
    }

    if (this.filesOf(folder).some((name) => OutputFolders.isGenerated(name))) {
      return true;
    }

    return OutputFolders.NAMES.has(path.posix.basename(folder)) && !this.isSource(folder);
  }

  private isSource(folder: string): boolean {
    if (this.tracked.has(folder)) {
      return true;
    }

    if (this.versioned?.has(folder) === false) {
      return false;
    }

    const parent = path.posix.dirname(folder);

    return parent !== "." && !this.filesOf(parent).some((name) => OutputFolders.isManifest(name));
  }

  /** The folders that hold files, at any depth. Hidden files, such as `.gitkeep`, are often in a folder of outputs. */
  private static foldersOf(files: readonly string[]): Set<string> {
    const folders = new Set<string>();

    for (const file of files.filter((name) => !path.posix.basename(name).startsWith("."))) {
      let folder = path.posix.dirname(file);

      while (folder !== "." && !folders.has(folder)) {
        folders.add(folder);
        folder = path.posix.dirname(folder);
      }
    }

    return folders;
  }

  /** The names in a folder on the disk; none when it cannot be read. */
  private static read(folder: string): string[] {
    try {
      return readdirSync(folder);
    } catch {
      return [];
    }
  }
}
