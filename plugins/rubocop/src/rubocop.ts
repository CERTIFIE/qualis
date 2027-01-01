import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { runTool, type Logger } from "@qualis/plugin-api";
import type { Cop } from "./cop.js";
import { NEWEST_KNOWN, type RubyProject } from "./ruby-project.js";

export type Offense = {
  cop_name: string;
  message: string;
  location: { start_line: number; start_column: number; last_line: number; last_column: number };
};

type Report = {
  metadata: { rubocop_version: string };
  files: { path: string; offenses: Offense[] }[];
};

type Settings = { cops: readonly Cop[]; rubyVersion: number };

const INSTALL = "gem install rubocop rubocop-rails rubocop-performance";
/** The first version that loads its extensions as plugins. */
const MIN_VERSION = [1, 72] as const;
const REPORT = "report.json";
const CONFIG = "config.json";

/**
 * Variables that change what Ruby or RuboCop load. Bundler sets some of them, to run the Gemfile of a project, and the
 * configuration of the run must be the one written here.
 */
const LEFT_OUT = /^(?:BUNDLE_|BUNDLER_|RUBOCOP_|RUBYOPT$|RUBYLIB$|RUBYGEMS_GEMDEPS$)/;

/** One argument of the `.rubocop` file, which RuboCop reads as a shell would. */
const quoted = (text: string): string => ["'", text.replaceAll("'", String.raw`'\''`), "'"].join("");

/**
 * Runs the RuboCop installed on the machine. It runs from a folder of its own, with a configuration of its own: a
 * `.rubocop.yml` or a `.rubocop` file of the analysed project can name Ruby files to load, and is never read.
 */
export class RuboCop {
  private readonly folder = mkdtempSync(path.join(tmpdir(), "qualis-rubocop-"));

  constructor(
    private readonly project: RubyProject,
    private readonly log: Logger,
    private readonly timeoutMinutes: number,
  ) {}

  /** The offenses of each file, by its absolute path. */
  async run(files: readonly string[], cops: readonly Cop[]): Promise<Map<string, Offense[]>> {
    try {
      this.writeContext(files);

      const report = await this.runWith({ cops, rubyVersion: this.project.rubyVersion() });

      RuboCop.checkVersion(report.metadata.rubocop_version);

      return new Map(report.files.map((file) => [path.resolve(this.folder, file.path), file.offenses]));
    } finally {
      rmSync(this.folder, { recursive: true, force: true });
    }
  }

  /** The files RuboCop looks for around it: its options, and copies of the lock file and of the database schema. */
  private writeContext(files: readonly string[]): void {
    const options = ["--format", "json", "--out", REPORT, "--config", CONFIG, "--cache-root", "cache"];
    const lines = [...options, "--ignore-unrecognized-cops", ...files].map(quoted);

    writeFileSync(path.join(this.folder, ".rubocop"), `${lines.join("\n")}\n`);

    for (const name of ["Gemfile.lock", "gems.locked", "db/schema.rb"]) {
      const text = this.project.read(name);

      if (text !== undefined) {
        mkdirSync(path.dirname(path.join(this.folder, name)), { recursive: true });
        writeFileSync(path.join(this.folder, name), text);
      }
    }
  }

  /** Runs RuboCop, again without what this installation does not have: an extension, or the version of Ruby. */
  private async runWith(settings: Settings): Promise<Report> {
    writeFileSync(path.join(this.folder, CONFIG), JSON.stringify(RuboCop.configuration(settings)));

    const errors = await runTool("rubocop", [], {
      cwd: this.folder,
      interpreter: "ruby",
      withoutEnv: LEFT_OUT,
      timeoutMinutes: this.timeoutMinutes,
      install: INSTALL,
    });

    try {
      return JSON.parse(readFileSync(path.join(this.folder, REPORT), "utf8")) as Report;
    } catch {
      const less = this.withoutMissing(settings, errors);

      if (!less) {
        throw new Error(`RuboCop failed: ${errors.trim().split("\n").slice(0, 3).join(" ") || "no output"}`);
      }

      return await this.runWith(less);
    }
  }

  private withoutMissing(settings: Settings, errors: string): Settings | undefined {
    const gem = /cannot load such file -- (rubocop-[a-z]+)/.exec(errors)?.[1];
    const cops = settings.cops.filter((cop) => cop.gem !== gem);

    if (gem !== undefined && cops.length < settings.cops.length) {
      this.log.log("warning", `${gem} is not installed: its rules are skipped (gem install ${gem})`);

      return { ...settings, cops };
    }

    return /unknown Ruby version/i.test(errors) && settings.rubyVersion > NEWEST_KNOWN
      ? { ...settings, rubyVersion: NEWEST_KNOWN }
      : undefined;
  }

  private static configuration({ cops, rubyVersion }: Settings): object {
    return {
      plugins: [...new Set(cops.map((cop) => cop.gem))].filter((gem) => gem !== "rubocop"),
      AllCops: { DisabledByDefault: true, SuggestExtensions: false, TargetRubyVersion: rubyVersion },
      ...Object.fromEntries(
        cops.map(({ name, Include, Exclude }) => [
          name,
          { Enabled: true, ...(Include && { Include }), ...(Exclude && { Exclude }) },
        ]),
      ),
    };
  }

  private static checkVersion(version: string): void {
    const [major = 0, minor = 0] = version.split(".").map(Number);

    if (major < MIN_VERSION[0] || (major === MIN_VERSION[0] && minor < MIN_VERSION[1])) {
      throw new Error(`RuboCop ${MIN_VERSION.join(".")} or later is needed, and ${version} is installed (${INSTALL})`);
    }
  }
}
