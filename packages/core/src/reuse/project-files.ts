import path from "node:path";
import fg from "fast-glob";
import { ConfigDefaults } from "../config/config-defaults.js";
import type { ResolvedConfig } from "../config/resolved-config.js";
import { DotnetProjects } from "../dotnet-projects.js";
import { FileDiscovery } from "../file-discovery.js";
import { GitRepository } from "../git/git-repository.js";
import { OutputFolders } from "../output-folders.js";
import { PosixPaths } from "../posix-paths.js";
import { ReportFiles } from "../analysis/report-files.js";
import { FileDigest } from "./file-digest.js";

/**
 * The files an analysis reads, as digests. They are those of the whole repository, or of the whole solution: a project
 * can read the types, the lockfile and the settings of the folders around it.
 */
export class ProjectFiles {
  /** Never read, whatever git says. */
  private static readonly NEVER = ["**/node_modules/**", "**/.git/**", "**/.qualis/**"];

  /** What Qualis writes in the output folder. */
  private static readonly RESULTS = [
    "report.json",
    "report.sarif",
    "solution.json",
    "history/**",
    "evidence/**",
    "*.tmp",
  ];

  /** Files that git usually ignores and a build generates, which the plugins and the dependency check read. */
  private static readonly GENERATED = ["**/*.{ts,tsx,mts,cts}", "**/obj/project.assets.json"];

  /** What the package managers write at every installation. */
  private static readonly INSTALLED = [".modules.yaml", ".package-lock.json", ".yarn-state.yml"];

  /** The digests of the sources already computed: the projects of a solution share theirs. */
  private readonly known = new Map<string, Promise<string>>();

  private constructor(
    private readonly root: string,
    private readonly isInGit: boolean,
  ) {}

  /** The files of the repository `folder` is in; outside git, those of the folder. */
  static async in(folder: string): Promise<ProjectFiles> {
    const top = await GitRepository.topLevel(folder);

    return new ProjectFiles(top ?? folder, top !== null);
  }

  /** The digest of the files people write: those git does not ignore, less the results of Qualis and the reports. */
  async sources(config: ResolvedConfig, outputDir: string): Promise<string> {
    const output = PosixPaths.toPosix(path.relative(this.root, outputDir));
    const ignored = [
      ...ProjectFiles.NEVER,
      ...ProjectFiles.RESULTS.map((name) => path.posix.join(output, name)),
      ...ProjectFiles.reports(config).map((pattern) => path.posix.join("**", pattern)),
    ];
    const key = JSON.stringify([config.respectGitignore, ignored]);
    const digest = this.known.get(key) ?? this.sourcesWithout(ignored, config.respectGitignore);

    this.known.set(key, digest);

    return await digest;
  }

  /** The digest of what tools write and the analysis reads: reports, generated code, installed packages. */
  async produced(config: ResolvedConfig, trustProject: boolean): Promise<string> {
    const reports = await ReportFiles.glob(ProjectFiles.reports(config), config.baseDir, () => undefined);
    const generated = await fg(ProjectFiles.GENERATED, {
      cwd: this.root,
      dot: true,
      followSymbolicLinks: false,
      suppressErrors: true,
      ignore: ProjectFiles.NEVER,
    });

    return await FileDigest.ofFiles(this.root, [
      ...reports,
      ...generated,
      ...(await ProjectFiles.errorLogs(config, trustProject)),
      ...this.installed(config.baseDir),
    ]);
  }

  private async sourcesWithout(ignored: string[], respectGitignore: boolean): Promise<string> {
    const isIgnored = FileDiscovery.matcher(ignored);
    const versioned = this.isInGit ? await GitRepository.listFiles(this.root) : [];
    const others = this.isInGit && respectGitignore ? [] : await this.onDisk();
    const files = [...versioned, ...others].filter((file) => !file.endsWith("/") && !isIgnored(file));

    return await FileDigest.ofFiles(this.root, files);
  }

  /** The files of the folders, less the build outputs and the reports: the analysis does not read those as sources. */
  private async onDisk(): Promise<string[]> {
    const outputs = await OutputFolders.of(this.root);
    const found = await fg("**/*", {
      cwd: this.root,
      dot: true,
      onlyFiles: false,
      markDirectories: true,
      followSymbolicLinks: false,
      suppressErrors: true,
      ignore: ConfigDefaults.BUILT_IN_EXCLUDES,
    });

    return found.filter((file) => !outputs.has(file));
  }

  private static reports(config: ResolvedConfig): string[] {
    return [...config.coverageReports, ...config.testReports, ...config.externalIssues.reports];
  }

  private static async errorLogs(config: ResolvedConfig, trustProject: boolean): Promise<string[]> {
    if (!config.externalIssues.dotnetErrorLogs) {
      return [];
    }

    const { files } = await FileDiscovery.discover(config.baseDir, {
      include: ["**/*proj"],
      exclude: config.exclude,
      respectGitignore: config.respectGitignore,
    });
    const projects = files.map((file) => file.path).filter((file) => DotnetProjects.isProjectFile(file));
    const logs = await DotnetProjects.findErrorLogs(
      config.baseDir,
      projects,
      trustProject ? undefined : () => undefined,
    );

    return logs.map((log) => log.file);
  }

  /** The mark of the last installation in the `node_modules` of a folder and of those above it, up to the root. */
  private installed(folder: string): string[] {
    const marks = ProjectFiles.INSTALLED.map((name) => path.join(folder, "node_modules", name));
    const above = path.dirname(folder);
    const isInside = folder !== this.root && above !== folder;

    return isInside ? [...marks, ...this.installed(above)] : marks;
  }
}
