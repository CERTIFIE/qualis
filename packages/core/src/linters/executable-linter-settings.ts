import { execFile } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import type { LinterConfig } from "./linter-config.js";

/** The part of ESLint's API that computes the configuration of a file. */
type EslintApi = {
  calculateConfigForFile(file: string): Promise<unknown>;
};

/**
 * The rules of an executable linter configuration (`eslint.config.js`, `oxlint.config.ts`), as the linter installed in
 * the analysed project computes them. This runs the project's code: only for a trusted project.
 */
export class ExecutableLinterSettings {
  private static readonly TIMEOUT_MS = 60_000;

  /** Files whose configuration stands for the project's: the rules of its TypeScript files, else of its JavaScript. */
  private static readonly SAMPLES: readonly string[] = ["qualis-sample.ts", "qualis-sample.js"];

  /** The `rules` of the configuration (name → level or [level, options…]); null when it cannot be computed. */
  static async rules(folder: string, config: LinterConfig): Promise<unknown> {
    try {
      // The linters compare file paths with their working folder: both by their real path.
      const real = realpathSync(folder);

      return config.linter === "oxlint"
        ? await ExecutableLinterSettings.oxlintRules(real, config)
        : await ExecutableLinterSettings.eslintRules(real, config);
    } catch {
      return null;
    }
  }

  /** ESLint of the project, with its flat or legacy configuration, for a TypeScript file and else a JavaScript one. */
  private static async eslintRules(folder: string, config: LinterConfig): Promise<unknown> {
    const entry = createRequire(path.join(folder, "package.json")).resolve("eslint");
    const module: unknown = await import(pathToFileURL(entry).href);
    const eslint = await ExecutableLinterSettings.eslint(module, folder, !config.file.startsWith(".eslintrc"));

    for (const sample of ExecutableLinterSettings.SAMPLES) {
      const rules = ExecutableLinterSettings.field(
        await eslint.calculateConfigForFile(path.join(folder, sample)),
        "rules",
      );

      if (rules !== undefined) {
        return rules;
      }
    }

    return null;
  }

  /** An ESLint instance of the module the project installed. */
  private static async eslint(module: unknown, cwd: string, flat: boolean): Promise<EslintApi> {
    const load = ExecutableLinterSettings.field(module, "loadESLint");

    if (typeof load !== "function") {
      throw new TypeError("ESLint 8.57 or later is needed");
    }

    const Eslint: unknown = await Reflect.apply(load, module, [{ useFlatConfig: flat }]);

    if (typeof Eslint !== "function") {
      throw new TypeError("loadESLint returned no class");
    }

    const instance: unknown = Reflect.construct(Eslint, [{ cwd }]);

    if (typeof ExecutableLinterSettings.field(instance, "calculateConfigForFile") !== "function") {
      throw new TypeError("ESLint has no calculateConfigForFile");
    }

    return instance as EslintApi;
  }

  /** Oxlint of the project, printing the configuration it would use. */
  private static async oxlintRules(folder: string, config: LinterConfig): Promise<unknown> {
    const manifestPath = createRequire(path.join(folder, "package.json")).resolve("oxlint/package.json");
    const bin = ExecutableLinterSettings.field(
      ExecutableLinterSettings.field(JSON.parse(readFileSync(manifestPath, "utf8")), "bin"),
      "oxlint",
    );

    if (typeof bin !== "string") {
      return null;
    }

    const { stdout } = await promisify(execFile)(
      process.execPath,
      [path.join(path.dirname(manifestPath), bin), "--print-config", "--config", config.file],
      { cwd: folder, timeout: ExecutableLinterSettings.TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024 },
    );

    return ExecutableLinterSettings.field(JSON.parse(stdout), "rules") ?? null;
  }

  private static field(value: unknown, key: string): unknown {
    // Reflect.get also finds methods, which live on the prototype.
    const found: unknown = typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined;

    return found;
  }
}
