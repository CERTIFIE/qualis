import path from "node:path";
import { PosixPaths } from "../../posix-paths.js";
import { ManifestFiles } from "./manifest-files.js";
import { NugetLock } from "./nuget-lock.js";
import { PackagesConfig } from "./packages-config.js";
import { ProjectAssets } from "./project-assets.js";
import { ProjectFile } from "./project-file.js";
import { TextLines } from "./text-lines.js";

/**
 * The NuGet manifests. For each project the most precise source wins: its NuGet lockfile, else the packages restored
 * in `obj/project.assets.json`, else the versions its project file asks for; then the legacy `packages.config`.
 */
export class NugetManifests {
  /** Project files whose packages are read from a more precise source. */
  private readonly covered = new Set<string>();
  private readonly projectFiles: string[];

  private constructor(private readonly files: ManifestFiles) {
    this.projectFiles = files.found.filter((f) => /\.(cs|fs|vb)proj$/i.test(f));
  }

  static async read(files: ManifestFiles): Promise<void> {
    const reader = new NugetManifests(files);
    const central = await reader.centralVersions();

    for (const assets of files.found.filter((f) => f.endsWith("obj/project.assets.json"))) {
      await reader.readAssets(assets);
    }

    for (const lock of files.named("packages.lock.json")) {
      await files.attempt(lock, "NuGet", "NuGet lockfile", (t) => NugetLock.parse(t, lock));

      for (const p of reader.projectFiles.filter((file) => ManifestFiles.dirOf(file) === ManifestFiles.dirOf(lock))) {
        reader.covered.add(p);
      }
    }

    for (const project of reader.projectFiles.filter((p) => !reader.covered.has(p))) {
      await reader.readProjectFile(project, central);
    }

    for (const config of files.named("packages.config")) {
      await files.attempt(config, "NuGet", "packages.config", (t) => PackagesConfig.parse(t, config));
    }
  }

  /** The versions of central package management, from every `Directory.Packages.props`. */
  private async centralVersions(): Promise<Map<string, string>> {
    const central = new Map<string, string>();

    for (const f of this.files.named("Directory.Packages.props")) {
      try {
        for (const [k, v] of ProjectFile.centralVersions(await this.files.read(f))) {
          central.set(k, v);
        }
      } catch (error) {
        this.files.warn(`Cannot read ${f}: ${(error as Error).message}`, f);
      }
    }

    return central;
  }

  /** The project an assets file was restored for: the one it names, else the one in the folder above `obj`. */
  private projectOf(assetsFile: string, projectPath: string | null): string | undefined {
    const named = projectPath ? PosixPaths.toPosix(path.relative(this.files.baseDir, projectPath)) : null;

    if (named && this.projectFiles.includes(named)) {
      return named;
    }

    const folder = ManifestFiles.dirOf(ManifestFiles.dirOf(assetsFile));

    return this.projectFiles.find((p) => ManifestFiles.dirOf(p) === folder);
  }

  private async readAssets(assetsFile: string): Promise<void> {
    try {
      const assets = ProjectAssets.parse(await this.files.read(assetsFile));
      const project = this.projectOf(assetsFile, assets.projectPath);

      // A project with a NuGet lockfile is read from the lockfile.
      if (!project || this.files.byDir.get(ManifestFiles.dirOf(project))?.has("packages.lock.json")) {
        return;
      }

      const text = await this.files.read(project);

      this.covered.add(project);

      this.files.manifests.push({
        path: project,
        ecosystem: "NuGet",
        kind: "restored .NET project (obj/project.assets.json)",
        packages: assets.packages.map((p) => ({
          ...p,
          manifest: project,
          line: p.direct ? TextLines.lineOf(text, `"${p.name}"`) : 1,
        })),
      });
    } catch (error) {
      this.files.warn(`Cannot read ${assetsFile}: ${(error as Error).message}`, assetsFile);
    }
  }

  private async readProjectFile(project: string, central: Map<string, string>): Promise<void> {
    try {
      const { packages, unresolved } = ProjectFile.parse(await this.files.read(project), project, central);

      if (packages.length > 0) {
        this.files.manifests.push({ path: project, ecosystem: "NuGet", kind: ".NET project file", packages });

        this.files.info(
          `${project}: only the ${packages.length} direct package reference(s) are checked; restore the project (dotnet restore) or enable a NuGet lockfile to check the transitive packages too`,
          project,
        );
      }

      if (unresolved.length > 0) {
        this.files.warn(
          `${project}: the version of ${unresolved.join(", ")} is a range or is missing, so it is not checked; restore the project or pin the version`,
          project,
        );
      }
    } catch (error) {
      this.files.warn(`Cannot read ${project}, its dependencies are not checked: ${(error as Error).message}`, project);
    }
  }
}
