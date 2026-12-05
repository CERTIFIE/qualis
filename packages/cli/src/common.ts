// Shared values of the CLI: version, exit codes, CI detection and the logger.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { LogLevel } from "@qualis/plugin-api";
import { dim, red } from "./format.js";

/** `--as` and `--projects` as `decideLayout` takes them. */
export function layoutFlags(values: { as?: string; projects?: string }): { as?: string; projects?: string[] } {
  const projects = values.projects?.split(",").map((p) => p.trim()).filter(Boolean);

  return { ...(values.as !== undefined && { as: values.as }), ...(projects && { projects }) };
}

export const MANIFEST = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
  version: string;
  /** Written by the release packing: the published name of the web UI package (@<owner>/qualis-ui). */
  qualis?: { ui?: string };
};

export const VERSION: string = MANIFEST.version;

/** Where the bundled plugins are installed (next to the CLI). */
export const CLI_DIR = path.dirname(fileURLToPath(import.meta.url));

/** The configuration schema as published with the documentation (a global install puts nothing in node_modules). */
export const CONFIG_SCHEMA_URL = "https://certifie.github.io/qualis/schemas/config.schema.json";

export const EXIT = { ok: 0, gateFailed: 1, error: 2 } as const;

/** Whether qualis runs in a CI pipeline: CI set to anything but false/0 (GitHub Actions, GitLab, Azure, Jenkins…). */
export function isCI(env: NodeJS.ProcessEnv = process.env): boolean {
  const ci = env["CI"]?.trim().toLowerCase();

  if (ci !== undefined && ci !== "" && ci !== "false" && ci !== "0") {
    return true;
  }

  return Boolean(env["TF_BUILD"] || env["JENKINS_URL"] || env["BUILDKITE"] || env["TEAMCITY_VERSION"]);
}

export function logger(verbose: boolean) {
  return {
    log(level: LogLevel, message: string) {
      if (level === "error") {
        process.stderr.write(red(`error: ${message}`) + "\n");
      } else if (verbose) {
        process.stderr.write(dim(`${level}: ${message}`) + "\n");
      }
    },
  };
}
