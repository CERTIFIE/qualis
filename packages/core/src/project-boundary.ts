import { realpath } from "node:fs/promises";
import path from "node:path";
import { OutsideProjectError } from "./outside-project-error.js";
import { PosixPaths } from "./posix-paths.js";

/** Keeps what Qualis writes for an untrusted project inside the project. */
export class ProjectBoundary {
  /**
   * Throws an OutsideProjectError when `target` (existing or not) leads outside `root`, for example through a
   * configured `../other` or a committed symbolic link. `what` names the location in the message.
   */
  static async assertInside(root: string, target: string, what: string): Promise<void> {
    const [realRoot, realTarget] = await Promise.all([
      ProjectBoundary.realLocation(root),
      ProjectBoundary.realLocation(target),
    ]);

    if (realTarget !== realRoot && PosixPaths.relativeTo(realRoot, realTarget) === null) {
      throw new OutsideProjectError(
        `${what} ${path.relative(root, target) || "."} leads outside the analysed project (to ${realTarget}), which is not trusted: ` +
          "check why the repository points there. Pass --output <dir> to choose the folder yourself, or --trust for a repository you trust",
      );
    }
  }

  /**
   * The real location of `target`, which may not exist yet: the links of the part that exists are resolved, the
   * rest is appended as written.
   */
  private static async realLocation(target: string): Promise<string> {
    let existing = path.resolve(target);
    const rest: string[] = [];

    for (;;) {
      try {
        return path.join(await realpath(existing), ...rest);
      } catch {
        const parent = path.dirname(existing);

        if (parent === existing) {
          return path.join(existing, ...rest);
        }

        rest.unshift(path.basename(existing));
        existing = parent;
      }
    }
  }
}
