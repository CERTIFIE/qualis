import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fg from "fast-glob";
import type { ResolvedConfig } from "../config/resolved-config.js";
import { CoreVersion } from "../core-version.js";
import { PluginFiles } from "../plugins/plugin-files.js";
import { PluginLoader } from "../plugins/plugin-loader.js";
import { FileDigest } from "./file-digest.js";

/**
 * The installed code that analyses a project: Qualis and the plugins that are not the project's own. Another version
 * can find something else in the same files, and so can the same version built again.
 */
export class InstalledCode {
  private static readonly OWN_DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  private static readonly PACKAGES = ["@qualis/schema", "@qualis/plugin-api"];

  /** The digest of the code; `resolveFrom` are the folders the caller looks for plugins from. */
  static async digest(config: ResolvedConfig, resolveFrom: string[]): Promise<string> {
    const places = { baseDir: config.baseDir, resolveFrom };
    const plugins = config.plugins
      .filter((reference) => PluginFiles.of(reference, places) === null)
      .flatMap((reference) => {
        if (typeof reference === "string") {
          return reference;
        }

        return "module" in reference ? reference.module : [];
      });
    const modules = [...InstalledCode.PACKAGES, ...plugins].flatMap(
      (name) => PluginLoader.moduleFile(name, { ...places, trustProject: false }) ?? [],
    );
    const folders = [InstalledCode.OWN_DIR, ...resolveFrom, ...modules.map((file) => path.dirname(file))];
    const files = await Promise.all([...new Set(folders)].map((folder) => InstalledCode.files(folder)));

    return FileDigest.ofText(
      JSON.stringify([CoreVersion.VALUE, process.version, await FileDigest.ofTimes(files.flat())]),
    );
  }

  /** The files of a folder of code, with the manifest and the programs (`bin/`) of its package. */
  private static async files(folder: string): Promise<string[]> {
    const root = InstalledCode.packageFolder(folder);
    const folders = root === null ? [folder] : [folder, path.join(root, "bin")];
    const found = await Promise.all(
      folders.map((cwd) =>
        fg("**/*", { cwd, absolute: true, dot: true, suppressErrors: true, ignore: ["**/node_modules/**"] }),
      ),
    );

    return [...found.flat(), ...(root === null ? [] : [path.join(root, "package.json")])];
  }

  private static packageFolder(folder: string): string | null {
    if (existsSync(path.join(folder, "package.json"))) {
      return folder;
    }

    const above = path.dirname(folder);

    return above === folder ? null : InstalledCode.packageFolder(above);
  }
}
