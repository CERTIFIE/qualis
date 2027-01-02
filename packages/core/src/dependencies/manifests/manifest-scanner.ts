import { realpath } from "node:fs/promises";
import path from "node:path";
import fg from "fast-glob";
import picomatch from "picomatch";
import { FileDiscovery } from "../../file-discovery.js";
import { PosixPaths } from "../../posix-paths.js";
import { Strings } from "../../strings.js";
import { GemManifests } from "./gem-manifests.js";
import { ManifestFiles } from "./manifest-files.js";
import type { ManifestNote } from "./manifest-note.js";
import type { ManifestScan } from "./manifest-scan.js";
import { NpmManifests } from "./npm-manifests.js";
import { NugetManifests } from "./nuget-manifests.js";
import { PrivateRegistries } from "./private-registries.js";

/**
 * Finds and reads the dependency manifests of a project. For each folder the most precise source wins:
 * a lockfile over the versions a project file asks for. Nothing is left out silently: every manifest that
 * cannot be read, and every package whose version cannot be determined, is a note.
 */
export class ManifestScanner {
  /**
   * Folders whose manifests are not the project's dependencies: test fixtures, examples, samples and documentation.
   * Their lockfiles describe what a test or an example installs, not what the project ships.
   */
  static readonly DEFAULT_SKIPPED_PATHS = [
    "**/test/**",
    "**/tests/**",
    "**/__tests__/**",
    "**/fixtures/**",
    "**/__fixtures__/**",
    "**/testdata/**",
    "**/example/**",
    "**/examples/**",
    "**/sample/**",
    "**/samples/**",
    "**/docs/**",
  ];

  private static readonly PATTERNS = [
    "**/package-lock.json",
    "**/npm-shrinkwrap.json",
    "**/pnpm-lock.yaml",
    "**/yarn.lock",
    "**/package.json",
    "**/packages.lock.json",
    "**/obj/project.assets.json",
    "**/*.csproj",
    "**/*.fsproj",
    "**/*.vbproj",
    "**/packages.config",
    "**/Directory.Packages.props",
    "**/Gemfile",
    "**/Gemfile.lock",
    "**/gems.rb",
    "**/gems.locked",
  ];

  /** Files that ask for packages without their exact versions. */
  private static readonly WITHOUT_VERSIONS = new Set(["package.json", "Gemfile", "gems.rb"]);

  static async scan(
    baseDir: string,
    exclude: string[],
    skipPaths: string[] = ManifestScanner.DEFAULT_SKIPPED_PATHS,
  ): Promise<ManifestScan> {
    const notes: ManifestNote[] = [];
    const found = ManifestScanner.skip(await ManifestScanner.list(baseDir, exclude), skipPaths, notes);
    // A manifest that is a link to a file outside the project is not read (untrusted repositories).
    const realBase = await realpath(baseDir);
    const inside = (rel: string) => FileDiscovery.isInside(realBase, path.join(baseDir, rel));
    const kept: string[] = [];

    for (const f of found) {
      if (await inside(f)) {
        kept.push(f);
      } else {
        notes.push({
          level: "warning",
          message: `${f} is a symbolic link to a path outside the project: not read, its dependencies are not checked`,
          path: f,
        });
      }
    }

    const files = new ManifestFiles(baseDir, kept, notes);

    await NpmManifests.read(files);
    await NugetManifests.read(files);
    await GemManifests.read(files);

    // Registry settings are read like the manifests: only from inside the project.
    await PrivateRegistries.mark(files.manifests, async (rel) =>
      (await inside(rel)) ? files.read(rel) : Promise.reject(new Error("outside")),
    );

    return { manifests: files.manifests.sort((a, b) => Strings.compare(a.path, b.path)), notes };
  }

  /** The manifest files of the project, relative to it, sorted. */
  private static async list(baseDir: string, exclude: string[]): Promise<string[]> {
    const found = await fg(ManifestScanner.PATTERNS, {
      cwd: baseDir,
      dot: true,
      // Links are listed too, so that one leading outside the project is reported.
      onlyFiles: false,
      markDirectories: true,
      followSymbolicLinks: false,
      ignore: ["**/node_modules/**", "**/.git/**", "**/.qualis/**", "**/bin/**", "**/vendor/bundle/**", ...exclude],
    });

    return found
      .filter((f) => !f.endsWith("/"))
      .map((p) => PosixPaths.toPosix(p))
      .sort((a, b) => Strings.compare(a, b));
  }

  /** The files outside the skipped folders; the skipped lockfiles and project files are a note. */
  private static skip(found: string[], skipPaths: string[], notes: ManifestNote[]): string[] {
    if (skipPaths.length === 0) {
      return found;
    }

    const skipped = picomatch(skipPaths, { dot: true });
    const left = found.filter((f) => skipped(f) && !ManifestScanner.WITHOUT_VERSIONS.has(path.posix.basename(f)));

    if (left.length > 0) {
      notes.push({
        level: "info",
        message:
          `${left.length} manifest(s) in test, fixture, example or documentation folders are not the project's dependencies and were not checked: ` +
          `${left.slice(0, 5).join(", ")}${left.length > 5 ? ", …" : ""} (dependencies.skipPaths)`,
      });
    }

    return found.filter((f) => !skipped(f));
  }
}
