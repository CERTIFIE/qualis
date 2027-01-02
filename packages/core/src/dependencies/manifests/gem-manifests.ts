import { GemfileLock } from "./gemfile-lock.js";
import { ManifestFiles } from "./manifest-files.js";

/** The manifests of Bundler: a gem has an exact version only in the lockfile. */
export class GemManifests {
  /** The lockfile of each file that lists gems. */
  private static readonly LOCKFILES = { Gemfile: "Gemfile.lock", "gems.rb": "gems.locked" };
  private static readonly ASKS_FOR_GEMS = /^[ \t]*(?:gem|gemspec)\b/m;

  static async read(files: ManifestFiles): Promise<void> {
    for (const [name, lockfile] of Object.entries(GemManifests.LOCKFILES)) {
      for (const lock of files.named(lockfile)) {
        await files.attempt(lock, "RubyGems", "Bundler lockfile", (text) => GemfileLock.parse(text, lock));
      }

      for (const gemfile of files.named(name)) {
        await GemManifests.checkLocked(files, gemfile, lockfile);
      }
    }
  }

  private static async checkLocked(files: ManifestFiles, gemfile: string, lockfile: string): Promise<void> {
    const isLocked = files.byDir.get(ManifestFiles.dirOf(gemfile))?.has(lockfile) ?? false;

    if (isLocked || !GemManifests.ASKS_FOR_GEMS.test(await files.read(gemfile).catch(() => ""))) {
      return;
    }

    files.warn(
      `${gemfile} asks for gems but has no lockfile (${lockfile}): their versions are not known, so they are not checked for vulnerabilities; run bundle lock`,
      gemfile,
    );
  }
}
