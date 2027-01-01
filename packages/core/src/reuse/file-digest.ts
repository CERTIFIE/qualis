import { createHash } from "node:crypto";
import { lstat, readFile, readlink, stat } from "node:fs/promises";
import path from "node:path";
import { Strings } from "../strings.js";

/** The digest of a list of files: it changes with their names and with what is in them. */
export class FileDigest {
  /** Files read at the same time. */
  private static readonly BATCH = 32;

  /** Above this size the time of the last change stands for the content. */
  private static readonly MAX_READ = 16 * 1024 * 1024;

  /** The SHA-256 of a text. */
  static ofText(text: string): string {
    return createHash("sha256").update(text).digest("hex");
  }

  /** The digest of the content of `files`, paths relative to `root` or absolute, in any order. */
  static async ofFiles(root: string, files: Iterable<string>): Promise<string> {
    return await FileDigest.of(root, files, (file) => FileDigest.content(file));
  }

  /** The digest of the size and the last change of `files`, without reading them. */
  static async ofTimes(files: Iterable<string>): Promise<string> {
    return await FileDigest.of(path.sep, files, async (file) => {
      const { size, mtimeMs } = await stat(file);

      return `${size} ${mtimeMs}`;
    });
  }

  private static async of(
    root: string,
    files: Iterable<string>,
    describe: (file: string) => Promise<string>,
  ): Promise<string> {
    const names = [...new Set(files)].sort((a, b) => Strings.compare(a, b));
    const lines: string[] = [];

    for (let i = 0; i < names.length; i += FileDigest.BATCH) {
      const batch = names.slice(i, i + FileDigest.BATCH).map(async (name) => {
        // A file deleted or that cannot be read: the analysis does not read it either.
        const content = await describe(path.resolve(root, name)).catch(() => null);

        return JSON.stringify([name, content]);
      });

      lines.push(...(await Promise.all(batch)));
    }

    return FileDigest.ofText(lines.join("\n"));
  }

  /** The content of a file, with the target of a link; only regular files are read. */
  private static async content(file: string): Promise<string> {
    const link = (await lstat(file)).isSymbolicLink() ? await readlink(file) : "";
    const info = await stat(file).catch(() => null);

    if (!info?.isFile()) {
      return `${link} no file`;
    }

    if (info.size > FileDigest.MAX_READ) {
      return `${link} ${info.size} ${info.mtimeMs}`;
    }

    return `${link} ${createHash("sha256")
      .update(await readFile(file))
      .digest("hex")}`;
  }
}
