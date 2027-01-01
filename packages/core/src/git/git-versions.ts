import type { FileVersion } from "./file-version.js";
import { GitCommand } from "./git-command.js";

/** Every content the files of a folder had in the commits behind the current revision. */
export class GitVersions {
  /** Contents are read together up to this size. */
  private static readonly BATCH_BYTES = 32 * 1024 * 1024;

  /**
   * The versions of the files of a folder, from the most recent commit; those after `since` only, when it is given.
   * Each content is listed once. Empty without commits.
   */
  static async list(cwd: string, since?: string): Promise<FileVersion[]> {
    const prefix = await GitCommand.tryRun(cwd, ["rev-parse", "--show-prefix"]);

    if (prefix === null || (await GitCommand.tryRun(cwd, ["rev-parse", "--verify", "--quiet", "HEAD"])) === null) {
      return [];
    }

    const out = await GitCommand.run(cwd, [
      "rev-list",
      "--objects",
      "--full-history",
      // A partial clone lacks some contents, and nothing is fetched.
      "--missing=allow-any",
      "HEAD",
      ...(since ? [`^${since}`] : []),
      ...(prefix ? ["--", "."] : []),
    ]);

    return out.split("\n").flatMap((line) => {
      const separator = line.indexOf(" ");
      const path = line.slice(separator + 1);

      return separator > 0 && path.startsWith(prefix) && path !== prefix
        ? [{ blob: line.slice(0, separator), path: path.slice(prefix.length) }]
        : [];
    });
  }

  /** The size of each content; folders, and the contents a partial clone lacks, are left out. */
  static async sizes(cwd: string, versions: readonly FileVersion[]): Promise<Map<string, number>> {
    const out = await GitCommand.runWithInput(
      cwd,
      ["cat-file", "--batch-check=%(objecttype) %(objectsize) %(objectname)"],
      GitVersions.names(versions),
    );

    return new Map(
      out
        .toString("utf8")
        .split("\n")
        .map((line) => line.split(" "))
        .filter(([type]) => type === "blob")
        .map(([, size, blob = ""]) => [blob, Number(size)] as const),
    );
  }

  /** Reads the contents in their order, a group at a time; `sizes` has the size of each. */
  static async *read(
    cwd: string,
    versions: readonly FileVersion[],
    sizes: ReadonlyMap<string, number>,
  ): AsyncGenerator<{ version: FileVersion; content: Buffer }> {
    let batch: FileVersion[] = [];
    let bytes = 0;

    for (const version of versions) {
      const size = sizes.get(version.blob) ?? 0;

      if (batch.length > 0 && bytes + size > GitVersions.BATCH_BYTES) {
        yield* await GitVersions.contents(cwd, batch);
        batch = [];
        bytes = 0;
      }

      batch.push(version);
      bytes += size;
    }

    if (batch.length > 0) {
      yield* await GitVersions.contents(cwd, batch);
    }
  }

  /** The commit that gave a content to a file, as its short name and its day; null when git finds none. */
  static async commitOf(cwd: string, { blob, path }: FileVersion): Promise<{ name: string; day: string } | null> {
    const out = await GitCommand.tryRun(cwd, [
      "log",
      "--no-show-signature",
      "--no-color",
      "--no-patch",
      "--full-history",
      `--find-object=${blob}`,
      "--format=%h %as",
      "--",
      `:(literal)${path}`,
    ]);
    // The oldest commit wrote the content, the others changed it or brought it back.
    const [name, day] = (out ?? "").split("\n").at(-1)?.split(" ") ?? [];

    return name && day ? { name, day } : null;
  }

  private static names(versions: readonly FileVersion[]): string {
    return versions.map(({ blob }) => `${blob}\n`).join("");
  }

  /** `<name> blob <size>\n<content>\n` for each content. */
  private static async contents(
    cwd: string,
    versions: readonly FileVersion[],
  ): Promise<{ version: FileVersion; content: Buffer }[]> {
    const out = await GitCommand.runWithInput(cwd, ["cat-file", "--batch"], GitVersions.names(versions));
    let offset = 0;

    return versions.map((version) => {
      const start = out.indexOf("\n", offset) + 1;
      const size = Number(out.toString("utf8", offset, start).trim().split(" ")[2]);

      offset = start + size + 1;

      return { version, content: out.subarray(start, start + size) };
    });
  }
}
