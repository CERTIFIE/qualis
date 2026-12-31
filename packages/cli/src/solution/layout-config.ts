import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ConfigDefaults } from "@qualis/core";
import type { QualisConfig } from "@qualis/schema";
import type { LayoutChoice } from "./layout-choice.js";

/** The choice between one project and a solution, in the configuration. */
export class LayoutConfig {
  /** The keys written first: `$schema`, then the layout right after the project, where a reader looks for it. */
  private static readonly FIRST: readonly string[] = ["$schema", "project", "layout", "solution"];

  /** The configuration with the choice applied: `layout: "project"`, or a `solution` section. */
  static apply(config: QualisConfig, choice: LayoutChoice): QualisConfig {
    const rest = { ...config };

    delete rest.layout;
    delete rest.solution;

    if (choice.as === "project") {
      return { ...rest, layout: "project" };
    }

    return {
      ...rest,
      solution: { ...(choice.name && { name: choice.name }), ...(choice.projects && { projects: choice.projects }) },
    };
  }

  /** Writes the choice into the root's configuration file (created when there is none); returns its path. */
  static save(baseDir: string, configFile: string | null, choice: LayoutChoice): string {
    const file = configFile ?? path.join(baseDir, ConfigDefaults.FILE_NAMES[0]);
    const current = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as QualisConfig) : {};
    const entries = Object.entries(LayoutConfig.apply(current, choice));
    const first = LayoutConfig.FIRST.flatMap((key) => entries.filter(([k]) => k === key));
    const others = entries.filter(([key]) => !LayoutConfig.FIRST.includes(key));

    writeFileSync(file, `${JSON.stringify(Object.fromEntries([...first, ...others]), null, 2)}\n`);

    return file;
  }
}
