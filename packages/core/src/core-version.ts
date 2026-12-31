import { readFileSync } from "node:fs";

/** The version of @qualis/core. */
export class CoreVersion {
  /** Read from the package.json of @qualis/core. */
  static readonly VALUE: string = (
    JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
  ).version;
}
