import { readFile } from "node:fs/promises";
import { stripBom } from "@qualis/plugin-api";
import { ConfigDefaults } from "../config/config-defaults.js";
import type { ResolvedConfig } from "../config/resolved-config.js";
import type { DiscoveredFile } from "../discovered-file.js";
import { FileDiscovery } from "../file-discovery.js";

/** The files that are, or are about to be, in the repository, and their text. */
export class VersionedFiles {
  /** Excluded from the analysis of the code, because it is not written by hand; what is in the repository counts here. */
  private static readonly NOT_VERSIONED = ["**/node_modules/**", "**/.git/**", "**/.qualis/**"];

  /** The files git does not ignore under a folder, less the ones `exclude` names. */
  static async discover(baseDir: string, config: ResolvedConfig) {
    return await FileDiscovery.discover(baseDir, {
      include: ["**/*"],
      exclude: VersionedFiles.excluded(config),
      respectGitignore: true,
      withOutputs: true,
    });
  }

  /** The patterns of `exclude`, without the folders left out only because nobody writes their code by hand. */
  static excluded(config: ResolvedConfig): string[] {
    const builtIn = new Set(ConfigDefaults.BUILT_IN_EXCLUDES);

    return [...VersionedFiles.NOT_VERSIONED, ...config.exclude.filter((pattern) => !builtIn.has(pattern))];
  }

  /** The text of a file; empty for a binary one, which is judged by its name. */
  static async textOf(file: DiscoveredFile): Promise<string> {
    return VersionedFiles.decode(await readFile(file.absolutePath));
  }

  /** The text of the content of a file; empty for a binary one. */
  static decode(content: Buffer): string {
    // UTF-16 with its byte order mark, as some Windows tools write it.
    if (content[0] === 0xff && content[1] === 0xfe) {
      return stripBom(content.toString("utf16le"));
    }

    return content.subarray(0, 8000).includes(0) ? "" : stripBom(content.toString("utf8"));
  }
}
