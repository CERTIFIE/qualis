import { lstatSync, readFileSync, writeFileSync } from "node:fs";
import { devNull } from "node:os";
import path from "node:path";
import { GitCommand } from "./git-command.js";
import { GitRepository } from "./git-repository.js";

/** Keeps the results of Qualis out of the commits of the project. */
export class GitIgnore {
  private static readonly RESULTS = ".qualis/";

  /** The folder in a line of the file, not a name that starts the same way (`.qualis.json`). */
  private static readonly NAMED = /\.qualis(?![\w.-])/;

  /**
   * Adds `.qualis/` to the `.gitignore` of a folder, created when there is none; returns whether it was added. Nothing
   * is written outside a git work tree, when a `.gitignore` of the repository ignores the folder already, or when the
   * one of `dir` names it.
   */
  static async addResults(dir: string): Promise<boolean> {
    if (!(await GitRepository.isWorkTree(dir)) || (await GitIgnore.isIgnored(dir))) {
      return false;
    }

    const file = path.join(dir, ".gitignore");
    const found = lstatSync(file, { throwIfNoEntry: false });

    // git does not read a .gitignore that is a link, and writing through it could change a file outside the project.
    if (found && !found.isFile()) {
      return false;
    }

    const current = found ? readFileSync(file, "utf8") : "";

    if (GitIgnore.isDecided(current)) {
      return false;
    }

    const newLine = current.includes("\r\n") ? "\r\n" : "\n";
    const separator = current === "" || current.endsWith("\n") ? "" : newLine;

    writeFileSync(file, `${current}${separator}${GitIgnore.RESULTS}${newLine}`);

    return true;
  }

  /** Whether a line already decides about the folder, also in part or to keep it (`.qualis/history/`, `!.qualis/`). */
  private static isDecided(content: string): boolean {
    return content.split("\n").some((line) => !line.startsWith("#") && GitIgnore.NAMED.test(line));
  }

  /** Whether the repository ignores the folder. The ignore file of the user is left out: the others do not have it. */
  private static async isIgnored(dir: string): Promise<boolean> {
    const ignored = await GitCommand.tryRun(dir, [
      "-c",
      `core.excludesFile=${devNull}`,
      "check-ignore",
      "--no-index",
      "--",
      GitIgnore.RESULTS,
    ]);

    return Boolean(ignored);
  }
}
