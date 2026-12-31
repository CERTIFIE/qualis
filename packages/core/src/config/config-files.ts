import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { QualisConfig } from "@qualis/schema";
import { SchemaValidator } from "../schema-validator.js";
import { ConfigDefaults } from "./config-defaults.js";
import { ConfigError } from "./config-error.js";

/** The configuration files of projects. */
export class ConfigFiles {
  /** Finds the configuration file of a project, if any. */
  static find(baseDir: string): string | null {
    for (const name of ConfigDefaults.FILE_NAMES) {
      const candidate = path.join(baseDir, name);

      if (existsSync(candidate)) {
        return candidate;
      }
    }

    return null;
  }

  /** Reads and validates a configuration file. */
  static read(file: string): QualisConfig {
    let data: unknown;

    try {
      data = JSON.parse(readFileSync(file, "utf8"));
    } catch (error) {
      throw new ConfigError(`Cannot read ${file}: ${(error as Error).message}`);
    }

    const result = SchemaValidator.validate("config", data);

    if (!result.valid) {
      throw new ConfigError(`Invalid configuration ${file}:\n  ${result.errors.join("\n  ")}`);
    }

    return data as QualisConfig;
  }
}
