import { lstatSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

type Gems = "rails" | "other" | "none";

/** The largest manifest that is read: a Gemfile.lock of hundreds of gems is far below. */
const MAX_BYTES = 4 * 1024 * 1024;

/** `gem "rails"` of a Gemfile, `add_dependency "railties"` of a gemspec, `rails (8.1.0)` of a Gemfile.lock. */
const IN_RUBY = /\b(?:gem|add_dependency|add_runtime_dependency)[ \t(]{1,8}["'](?:rails|railties)["']/;
const IN_LOCK = /^ {4}(?:rails|railties) \(/;

/**
 * Tells which files belong to a Ruby on Rails project, from the gems their folder or a folder above it asks for. The
 * files are only read, never run.
 */
export class RailsProjects {
  private readonly folders = new Map<string, Gems>();

  constructor(
    private readonly baseDir: string,
    private readonly setting?: boolean,
  ) {}

  /**
   * Whether the Rails rules apply to a file (its path in the project). Without any Gemfile or gemspec above the file
   * nothing says which framework it is for: the rules apply, because what they look for is the API of Rails.
   */
  includes(file: string): boolean {
    if (this.setting !== undefined) {
      return this.setting;
    }

    let found: Gems = "none";

    for (let folder = path.posix.dirname(file); ; folder = path.posix.dirname(folder)) {
      const gems = this.gemsOf(folder);

      if (gems === "rails") {
        return true;
      }

      found = gems === "other" ? gems : found;

      if (folder === "." || folder === "/") {
        return found === "none";
      }
    }
  }

  private gemsOf(folder: string): Gems {
    const known = this.folders.get(folder);

    if (known !== undefined) {
      return known;
    }

    const gems = RailsProjects.readGems(path.join(this.baseDir, folder));

    this.folders.set(folder, gems);

    return gems;
  }

  private static readGems(folder: string): Gems {
    let names: string[];

    try {
      names = readdirSync(folder);
    } catch {
      return "none";
    }

    const texts = names
      .filter((name) => /^(?:Gemfile(?:\.lock)?|gems\.(?:rb|locked)|.+\.gemspec)$/.test(name))
      .map((name) => RailsProjects.read(path.join(folder, name)))
      .filter((text) => text !== undefined);

    if (texts.length === 0) {
      return "none";
    }

    return texts.some(RailsProjects.asksForRails) ? "rails" : "other";
  }

  /** Whether a line of a manifest, comments apart, asks for Rails. */
  private static asksForRails(this: void, text: string): boolean {
    return text.split("\n").some((line) => IN_LOCK.test(line) || IN_RUBY.test(line.split("#", 1)[0] ?? ""));
  }

  /** The text of a regular file; a link could lead out of the project and is not followed. */
  private static read(file: string): string | undefined {
    try {
      const stat = lstatSync(file);

      return stat.isFile() && stat.size <= MAX_BYTES ? readFileSync(file, "utf8") : undefined;
    } catch {
      return undefined;
    }
  }
}
