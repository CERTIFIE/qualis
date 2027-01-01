import { lstatSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { PluginFile } from "@qualis/plugin-api";

/** The largest manifest that is read: a Gemfile.lock of hundreds of gems is far below. */
const MAX_BYTES = 8 * 1024 * 1024;

const OLDEST = 2.7;

/** Assumed when the project does not say its version, and the newest that every supported RuboCop knows. */
export const NEWEST_KNOWN = 3.4;

const APPLICATION = "config/application.rb";

/** Each file that says the version of Ruby, with what finds it there. */
const VERSIONS: readonly (readonly [RegExp, RegExp])[] = [
  [/^\.ruby-version$/, /^\s*(?:ruby-)?(\d+\.\d+)/],
  [/^\.tool-versions$/, /^ruby[ \t]+(\d+\.\d+)/m],
  [/^(?:Gemfile\.lock|gems\.locked)$/, /^RUBY VERSION\r?\n {2,8}ruby (\d+\.\d+)/m],
  [/\.gemspec$/, /\.required_ruby_version\s{0,8}=[^\d\n]{0,40}(\d+\.\d+)/],
];

/** What RuboCop needs to know of a project, read from its files without running any of them. */
export class RubyProject {
  /** The folders of the Ruby on Rails applications, relative to the project; a gem is the one of its dummy application. */
  private readonly applications: string[];

  constructor(
    private readonly baseDir: string,
    files: readonly PluginFile[],
  ) {
    this.applications = files
      .filter(({ path: file }) => file === APPLICATION || file.endsWith(`/${APPLICATION}`))
      .map(({ path: file }) => file.slice(0, -APPLICATION.length).replace(/(?:^|\/)(?:test|spec)\/[\w-]+\/$/, "/"))
      .map((folder) => folder.replace(/^\//, ""))
      .sort((a, b) => a.length - b.length);
  }

  get usesRails(): boolean {
    return this.applications.length > 0;
  }

  /** Whether a file, by its path in the project, belongs to a Ruby on Rails application. */
  isOfRails(file: string): boolean {
    return this.applications.some((folder) => file.startsWith(folder));
  }

  /** The version of Ruby the code is written for, as RuboCop wants it. */
  rubyVersion(): number {
    for (const folder of new Set([this.root, this.baseDir])) {
      const names = RubyProject.namesIn(folder);

      for (const [file, version] of VERSIONS) {
        const found = names
          .filter((name) => file.test(name))
          .map((name) => version.exec(this.read(name, folder) ?? "")?.[1])
          .find((text) => text !== undefined);

        if (found !== undefined) {
          return Math.max(OLDEST, Number(found));
        }
      }
    }

    return NEWEST_KNOWN;
  }

  /** The text of a file of the first application, or of the project: a regular file, as a link could lead out of it. */
  read(name: string, folder = this.root): string | undefined {
    const file = path.join(folder, name);

    try {
      const stat = lstatSync(file);

      return stat.isFile() && stat.size <= MAX_BYTES ? readFileSync(file, "utf8") : undefined;
    } catch {
      return undefined;
    }
  }

  private get root(): string {
    return path.join(this.baseDir, this.applications[0] ?? "");
  }

  private static namesIn(folder: string): string[] {
    try {
      return readdirSync(folder);
    } catch {
      return [];
    }
  }
}
