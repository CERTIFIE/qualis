// Finds and reads qualis.config.json files.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { QualisConfig } from "@qualis/schema";
import { validate } from "./validation.js";
import { ConfigError } from "./config-model.js";
import { CONFIG_FILE_NAMES } from "./config-defaults.js";

/** Finds the configuration file of a project, if any. */
export function findConfigFile(baseDir: string): string | null {
  for (const name of CONFIG_FILE_NAMES) {
    const candidate = path.join(baseDir, name);

    if (existsSync(candidate)) {
      return candidate;
    }
  }

  return null;
}

/** Reads and validates a configuration file. */
export function readConfigFile(file: string): QualisConfig {
  let data: unknown;

  try {
    data = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new ConfigError(`Cannot read ${file}: ${(error as Error).message}`);
  }

  const result = validate("config", data);

  if (!result.valid) {
    throw new ConfigError(`Invalid configuration ${file}:\n  ${result.errors.join("\n  ")}`);
  }

  return data as QualisConfig;
}
