import path from "node:path";
import { LineIndex } from "@qualis/plugin-api";

/** A file git does not ignore, as the detectors see it. */
export class SensitiveFile {
  /** Data and configuration files, where a value needs no quotes. */
  private static readonly DATA =
    /\.(?:env|json|jsonc|json5|ya?ml|toml|ini|cfg|conf|config|properties|tfvars|xml|plist|npmrc|pypirc)$/;

  private static readonly TEMPLATE = /[._-](?:example|sample|template|tmpl|dist|defaults?|schema)(?:\.[a-z0-9]+)?$/;

  private static readonly LOCKFILE =
    /^(?:package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock|packages\.lock\.json|bun\.lockb?|composer\.lock|cargo\.lock|poetry\.lock|uv\.lock|gemfile\.lock|go\.sum)$/;

  readonly lines: LineIndex;
  /** The name of the file, in lower case. */
  readonly name: string;

  /**
   * `text` is empty for a binary file. `analyzed` tells that a language plugin analyses the file: its own rule reports
   * the credentials assigned to variables.
   */
  constructor(
    readonly file: string,
    readonly text: string,
    readonly analyzed = false,
  ) {
    this.lines = new LineIndex(text);
    this.name = path.posix.basename(file).toLowerCase();
  }

  /** `.env`, `.env.local`, `prod.env`. */
  get isEnvironment(): boolean {
    return /^\.env(?:\.|$)/.test(this.name) || this.name.endsWith(".env");
  }

  get isData(): boolean {
    return this.isEnvironment || SensitiveFile.DATA.test(this.name);
  }

  /** A file that shows which values to give (`.env.example`), without giving them. */
  get isTemplate(): boolean {
    return SensitiveFile.TEMPLATE.test(this.name);
  }

  /** A file a package manager writes: names of packages, addresses of registries and hashes. */
  get isLockfile(): boolean {
    return SensitiveFile.LOCKFILE.test(this.name);
  }

  get extension(): string {
    return path.posix.extname(this.name);
  }

  /** The text of the line of an offset. */
  lineAt(offset: number): string {
    return this.lines.lineText(this.lines.lineOf(offset));
  }
}
