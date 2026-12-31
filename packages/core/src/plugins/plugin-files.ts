import { existsSync, realpathSync } from "node:fs";
import path from "node:path";
import type { PluginReference, ProcessPluginReference } from "@qualis/schema";
import type { LoadPluginOptions } from "./load-plugin-options.js";
import { PluginLoader } from "./plugin-loader.js";

type Places = Pick<LoadPluginOptions, "baseDir" | "resolveFrom">;

/** Where the code of the plugins a trusted project provides starts from. */
export class PluginFiles {
  /**
   * The files (or folders) the code of a plugin starts from when the project is trusted, as absolute paths. Empty when
   * they are not known, as for a command that names no file; null when the plugin is Qualis's own, not the project's.
   */
  static of(reference: PluginReference, places: Places): string[] | null {
    if (typeof reference === "object" && "command" in reference) {
      return PluginFiles.ofCommand(reference, places.baseDir);
    }

    const specifier = typeof reference === "string" ? reference : reference.module;
    const file = PluginLoader.moduleFile(specifier, { ...places, trustProject: true });

    if (file === null) {
      return [];
    }

    const own = PluginLoader.moduleFile(specifier, { ...places, trustProject: false });

    return own !== null && PluginFiles.real(own) === PluginFiles.real(file) ? null : [file];
  }

  /** The files a command names: in its arguments (`tools/plugin.py`, `--import=./hook.js`) and its environment. */
  private static ofCommand(reference: ProcessPluginReference, baseDir: string): string[] {
    const cwd = path.resolve(baseDir, reference.cwd ?? ".");
    const words = [...(reference.args ?? []), ...Object.values(reference.env ?? {})].flatMap((text) => [
      text,
      ...text.split(/[\s=:;,"']+/),
    ]);
    const inProject = path.relative(baseDir, path.resolve(cwd, reference.command)).split(path.sep)[0] !== "..";

    if (inProject) {
      words.push(reference.command);
    }

    return [...new Set(words.filter((word) => word !== "").map((word) => path.resolve(cwd, word)))].filter((file) =>
      existsSync(file),
    );
  }

  private static real(file: string): string {
    return existsSync(file) ? realpathSync(file) : file;
  }
}
