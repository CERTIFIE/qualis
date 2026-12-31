import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

type PackageJson = {
  version: string;
  /** Written by the release packing: the published name of the web UI package (@<owner>/qualis-ui). */
  qualis?: { ui?: string };
};

/** The package of the command line: its version, its folder and the web UI published with it. */
export class CliManifest {
  private static readonly PACKAGE = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  ) as PackageJson;

  static readonly VERSION: string = CliManifest.PACKAGE.version;

  /** The published name of the web UI package; undefined in a build of the repository. */
  static readonly UI_PACKAGE: string | undefined = CliManifest.PACKAGE.qualis?.ui;

  /** Where the bundled plugins are installed (next to the CLI). */
  static readonly DIR: string = path.dirname(fileURLToPath(import.meta.url));
}
