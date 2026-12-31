import type { CommitHistory as History } from "@qualis/schema";
import { GitCommand } from "./git-command.js";

/** Counts of the commits behind the analysed revision. Names and addresses are only counted, never kept. */
export class CommitHistory {
  /** The history of a folder; null without commits, and in a shallow clone, which holds only a part of it. */
  static async read(cwd: string): Promise<History | null> {
    if ((await GitCommand.tryRun(cwd, ["rev-parse", "--is-shallow-repository"])) !== "false") {
      return null;
    }

    const prefix = await GitCommand.tryRun(cwd, ["rev-parse", "--show-prefix"]);
    const log = await GitCommand.tryRun(cwd, [
      "log",
      "--no-merges",
      // `log.showSignature` of the repository would run the program its `gpg.program` names.
      "--no-show-signature",
      "--no-color",
      "--date=short",
      "--format=%ad %aE",
      ...(prefix ? ["--", "."] : []),
    ]);

    return log ? CommitHistory.count(log.split("\n")) : null;
  }

  /** `commits` are lines with the day of the commit, in the time zone of its author, and the author's address. */
  private static count(commits: string[]): History {
    const authorDays = new Set(commits.map((line) => line.toLowerCase()));
    const authors = new Set([...authorDays].map((line) => line.slice(line.indexOf(" "))));
    const days = [...authorDays].map((line) => line.slice(0, line.indexOf(" "))).sort();

    return {
      commits: commits.length,
      authors: authors.size,
      authorDays: authorDays.size,
      firstDay: days.at(0) ?? "",
      lastDay: days.at(-1) ?? "",
    };
  }
}
