import { existsSync } from "node:fs";
import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import fg from "fast-glob";
import { FileDiscovery } from "./file-discovery.js";
import { PosixPaths } from "./posix-paths.js";

/** The build error log (SARIF) of one .NET project. */
export type ProjectErrorLog = {
  /** Project file, relative to the project root. */
  project: string;
  /** Absolute path of the SARIF file. */
  file: string;
};

/** The .NET projects of an analysed project and the build error logs their compilers write. */
export class DotnetProjects {
  private static readonly PROJECT_EXTENSIONS = [".csproj", ".vbproj"];

  /** Whether a path is a .NET project file. */
  static isProjectFile(file: string): boolean {
    const lower = file.toLowerCase();

    return DotnetProjects.PROJECT_EXTENSIONS.some((e) => lower.endsWith(e));
  }

  /**
   * Maps each file to the project that compiles it: the project file in the nearest folder above it, as the SDK's
   * default `Compile` items do. Returns undefined for files that no project folder contains.
   */
  static projectOwner(projects: string[]): (file: string) => string | undefined {
    const byDir = new Map<string, string>();

    for (const p of projects) {
      const dir = path.posix.dirname(p);

      // Two project files in one folder share its sources; the first in order wins.
      if (!byDir.has(dir)) {
        byDir.set(dir, p);
      }
    }

    return (file) => {
      for (let dir = path.posix.dirname(file); ; dir = path.posix.dirname(dir)) {
        const owner = byDir.get(dir);

        if (owner) {
          return owner;
        }

        if (dir === "." || dir === "/" || dir === "") {
          return byDir.get(".");
        }
      }
    };
  }

  /**
   * Finds the build error logs of .NET projects: the `ErrorLog` declared in the project file or its
   * `Directory.Build.props`, otherwise the `*.sarif` files of the project folder
   * (`dotnet build -p:ErrorLog=build.sarif` writes there). With `onOutside`, the logs outside `baseDir`, also through a
   * link, are left out and `onOutside` hears of their project.
   */
  static async findErrorLogs(
    baseDir: string,
    projects: string[],
    onOutside?: (project: string) => void,
  ): Promise<ProjectErrorLog[]> {
    const found: ProjectErrorLog[] = [];
    const realBase = await realpath(baseDir);

    for (const project of projects) {
      const projectFile = path.join(baseDir, project);
      const pattern = await DotnetProjects.errorLogOf(projectFile, baseDir);

      // Not even searched: a pattern can name any folder of the machine.
      if (onOutside && pattern && PosixPaths.relativeTo(baseDir, pattern) === null) {
        onOutside(project);
        continue;
      }

      const files = pattern
        ? await fg(fg.escapePath(pattern).replace(/\\\*/g, "*"), { absolute: true, onlyFiles: true, dot: true })
        : await fg("*.sarif", { cwd: path.dirname(projectFile), absolute: true, onlyFiles: true, dot: true });

      for (const file of files.sort()) {
        if (onOutside && !(await FileDiscovery.isInside(realBase, file))) {
          onOutside(project);
        } else {
          found.push({ project, file: path.resolve(file) });
        }
      }
    }

    return found;
  }

  /** Number of the given files modified after the error log was written. */
  static async newerThan(errorLog: string, files: string[]): Promise<number> {
    const written = (await stat(errorLog)).mtimeMs;
    let newer = 0;

    for (const file of files) {
      const modified = await stat(file).then(
        (s) => s.mtimeMs,
        // Deleted meanwhile.
        () => 0,
      );

      if (modified > written) {
        newer++;
      }
    }

    return newer;
  }

  /** The glob pattern of the `ErrorLog` a project declares, itself or in its `Directory.Build.props`. */
  private static async errorLogOf(projectFile: string, baseDir: string): Promise<string | undefined> {
    const own = DotnetProjects.declaredErrorLog(await readFile(projectFile, "utf8").catch(() => ""));

    if (own) {
      return DotnetProjects.errorLogPattern(own, projectFile, projectFile);
    }

    const props = DotnetProjects.directoryBuildProps(path.dirname(projectFile), baseDir);
    const inherited = props
      ? DotnetProjects.declaredErrorLog(await readFile(props, "utf8").catch(() => ""))
      : undefined;

    return props && inherited ? DotnetProjects.errorLogPattern(inherited, projectFile, props) : undefined;
  }

  /** Value of the last `<ErrorLog>` element of an MSBuild file (conditions are not evaluated). */
  private static declaredErrorLog(xml: string): string | undefined {
    const values = [...xml.replace(/<!--[\s\S]*?-->/g, "").matchAll(/<ErrorLog(?:\s[^>]*)?>([^<]*)<\/ErrorLog>/g)].map(
      (m) => (m[1] ?? "").trim(),
    );

    return values.filter((v) => v !== "").pop();
  }

  /** The `Directory.Build.props` MSBuild imports for a project: the nearest one up to the project root. */
  private static directoryBuildProps(projectDir: string, baseDir: string): string | undefined {
    for (let dir = projectDir; ; dir = path.dirname(dir)) {
      const candidate = path.join(dir, "Directory.Build.props");

      if (existsSync(candidate)) {
        return candidate;
      }

      if (PosixPaths.relativeTo(baseDir, dir) === null) {
        return undefined;
      }
    }
  }

  /** Expands the MSBuild properties of an `ErrorLog` value into a glob pattern (unknown properties match anything). */
  private static errorLogPattern(value: string, projectFile: string, declaredIn: string): string {
    const projectDir = path.dirname(projectFile);
    const known: Record<string, string> = {
      msbuildprojectdirectory: projectDir,
      projectdir: projectDir + path.sep,
      msbuildprojectname: path.basename(projectFile, path.extname(projectFile)),
      projectname: path.basename(projectFile, path.extname(projectFile)),
      msbuildprojectfile: path.basename(projectFile),
      msbuildthisfiledirectory: path.dirname(declaredIn) + path.sep,
    };
    const file = value.replace(/,\s*version\s*=.*$/i, "");
    const expanded = file.replace(/\$\(([^)]+)\)/g, (_, name: string) => known[name.toLowerCase()] ?? "*");

    // Relative paths are resolved by the compiler against the project folder.
    return PosixPaths.toPosix(path.resolve(projectDir, expanded.replace(/\\/g, "/")));
  }
}
