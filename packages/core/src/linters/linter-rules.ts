import { readFileSync } from "node:fs";
import path from "node:path";
import type { RuleDefinition, Severity } from "@qualis/schema";
import { ExecutableLinterSettings } from "./executable-linter-settings.js";
import { Jsonc } from "./jsonc.js";
import type { LinterConfig, LinterId } from "./linter-config.js";
import type { LinterDecision, LinterSetting } from "./linter-decision.js";
import { LinterDetector } from "./linter-detector.js";

/**
 * A configuration and the rule settings read from it; null settings when they are unknown: an executable configuration
 * of a project that is not trusted, or a configuration that could not be read.
 */
type Source = {
  config: LinterConfig;
  settings: Map<string, LinterSetting> | null;
  untrusted: boolean;
};

/**
 * The rule settings of the analysed project's linters, read from their configurations without running any code. A
 * Qualis rule follows the settings of the rules its `equivalents` name.
 */
export class LinterRules {
  /** The linters each key of `equivalents` stands for: ESLint names are Oxlint names too. */
  private static readonly LINTERS_OF: Readonly<Record<string, readonly LinterId[]>> = {
    eslint: ["eslint", "oxlint"],
    dotnet: ["dotnet"],
  };

  /** ESLint and Oxlint use one configuration file each; the .NET analyzers combine theirs. */
  private static readonly SINGLE_FILE: ReadonlySet<LinterId> = new Set(["eslint", "oxlint"]);

  private static readonly LEVELS: Readonly<Record<string, LinterSetting>> = {
    "0": "off",
    off: "off",
    allow: "off",
    none: "off",
    silent: "off",
    suggestion: "info",
    "1": "warn",
    warn: "warn",
    warning: "warn",
    "2": "error",
    error: "error",
    deny: "error",
  };

  private static readonly ORDER: readonly LinterSetting[] = ["off", "info", "warn", "error"];

  private static readonly SEVERITIES: readonly Severity[] = ["info", "minor", "major", "critical", "blocker"];

  private static readonly NAMES: Readonly<Record<LinterId, string>> = {
    eslint: "ESLint",
    oxlint: "Oxlint",
    dotnet: "The .NET analyzers",
  };

  private constructor(private readonly sources: readonly Source[]) {}

  /**
   * The linter settings of a project folder. The executable configurations run only when the project is trusted, by
   * the linter installed in the project; otherwise their settings stay unknown.
   */
  static async load(folder: string, trusted: boolean): Promise<LinterRules> {
    const configs = LinterDetector.detect(folder);

    if (!trusted) {
      return LinterRules.read(folder, configs);
    }

    const executable = new Map<string, unknown>();

    for (const config of configs.filter((c) => c.executable)) {
      executable.set(config.file, await ExecutableLinterSettings.rules(folder, config));
    }

    return LinterRules.read(folder, configs, executable);
  }

  /**
   * Reads the declarative configurations among `configs` (JSON, JSONC, .editorconfig) without running any code. The
   * `rules` of the executable ones come from `executable`, by file, when the project is trusted; null when it is not.
   */
  static read(
    folder: string,
    configs: readonly LinterConfig[],
    executable: ReadonlyMap<string, unknown> | null = null,
  ): LinterRules {
    const used = configs.filter(
      (c, i) => !LinterRules.SINGLE_FILE.has(c.linter) || configs.findIndex((o) => o.linter === c.linter) === i,
    );

    return new LinterRules(
      used.map((config) => {
        if (!config.executable) {
          return { config, settings: LinterRules.readDeclarative(folder, config), untrusted: false };
        }

        const rules = executable?.get(config.file);

        return {
          config,
          settings: rules === null || rules === undefined ? null : LinterRules.readRules(rules, config.linter),
          untrusted: executable === null,
        };
      }),
    );
  }

  /** The configurations whose settings are unknown: their overlapping Qualis rules do not run. */
  unread(): LinterConfig[] {
    return this.sources.filter((s) => s.settings === null).map((s) => s.config);
  }

  /**
   * What the project's linters say about a rule; null when no linter configuration sets its equivalents. Each
   * equivalent takes its setting from the first configuration that names it; the rule follows the highest of them,
   * so that `no-unused-vars: off` with `@typescript-eslint/no-unused-vars: error` keeps it on.
   */
  decide(rule: Pick<RuleDefinition, "equivalents">): LinterDecision | null {
    const settled = new Set<string>();
    let decision: LinterDecision | null = null;

    for (const source of this.sources) {
      const names = LinterRules.namesFor(rule, source.config.linter);

      if (names.length > 0 && source.settings === null) {
        return { linter: source.config.linter, file: source.config.file, setting: null };
      }

      for (const name of names.filter((n) => !settled.has(n))) {
        const setting = source.settings?.get(name);

        if (setting === undefined) {
          continue;
        }

        settled.add(name);

        if (LinterRules.stronger(setting, decision?.setting)) {
          decision = { linter: source.config.linter, file: source.config.file, setting };
        }
      }
    }

    return decision;
  }

  /**
   * How a rule runs under the project's linter, or null when the linter does not set it: off when the linter turns
   * its equivalents off or its configuration could not be read; otherwise on, `error` at major or above, `warn` at
   * minor or below, `info` at info.
   */
  follow(rule: RuleDefinition): { enabled: boolean; severity: Severity; decision: LinterDecision } | null {
    const decision = this.decide(rule);

    if (decision === null) {
      return null;
    }

    const severity = LinterRules.severityFor(decision.setting, rule.severity);

    return { enabled: severity !== null, severity: severity ?? rule.severity, decision };
  }

  /** The warning for a configuration that could not be read, with the number of Qualis rules that did not run. */
  unreadWarning(file: string, rules: number): string {
    const source = this.sources.find((s) => s.config.file === file);
    const name = LinterRules.NAMES[source?.config.linter ?? "eslint"];
    const count = rules === 1 ? "the Qualis rule it overlaps was" : `the ${rules} Qualis rules it overlaps were`;

    return source?.untrusted
      ? `${name} is configured (${file}) but the project is not trusted: its configuration was not read, and ${count} ` +
          "not checked. Run with --trust, or import its report with --external."
      : `${name} configuration ${file} could not be read: ${count} not checked.`;
  }

  /** The Qualis severity of a rule its linter sets, or null when the rule is off. */
  private static severityFor(setting: LinterSetting | null, own: Severity): Severity | null {
    const rank = LinterRules.SEVERITIES.indexOf(own);

    switch (setting) {
      case "error":
        return LinterRules.SEVERITIES[Math.max(rank, LinterRules.SEVERITIES.indexOf("major"))] ?? own;
      case "warn":
        return LinterRules.SEVERITIES[Math.min(rank, LinterRules.SEVERITIES.indexOf("minor"))] ?? own;
      case "info":
        return "info";
      default:
        return null;
    }
  }

  /** The names of the rule's equivalents in a linter's configuration. */
  private static namesFor(rule: Pick<RuleDefinition, "equivalents">, linter: LinterId): string[] {
    return Object.entries(rule.equivalents ?? {})
      .filter(([key]) => LinterRules.LINTERS_OF[key]?.includes(linter))
      .flatMap(([, names]) => names);
  }

  /** Whether a setting beats the one found so far: the first one, or a higher level. */
  private static stronger(setting: LinterSetting, current: LinterSetting | null | undefined): boolean {
    return current == null || LinterRules.ORDER.indexOf(setting) > LinterRules.ORDER.indexOf(current);
  }

  /** The settings of a JSON, JSONC or .editorconfig configuration; null when it cannot be read. */
  private static readDeclarative(folder: string, config: LinterConfig): Map<string, LinterSetting> | null {
    try {
      const text = readFileSync(path.join(folder, config.file), "utf8");

      if (config.linter === "dotnet") {
        return LinterRules.readEditorConfig(text);
      }

      const parsed = Jsonc.parse(text);
      const section = config.file === "package.json" ? LinterRules.field(parsed, "eslintConfig") : parsed;

      return LinterRules.readRules(LinterRules.field(section, "rules"), config.linter);
    } catch {
      return null;
    }
  }

  /** `rules` of an ESLint or Oxlint configuration: name → level, or [level, options…]. */
  private static readRules(rules: unknown, linter: LinterId): Map<string, LinterSetting> {
    const settings = new Map<string, LinterSetting>();

    if (typeof rules !== "object" || rules === null) {
      return settings;
    }

    for (const [name, value] of Object.entries(rules)) {
      const level: unknown = Array.isArray(value) ? value[0] : value;
      const setting = LinterRules.LEVELS[String(level).toLowerCase()];

      if (setting !== undefined) {
        settings.set(linter === "oxlint" ? LinterRules.eslintName(name) : name, setting);
      }
    }

    return settings;
  }

  /** `dotnet_diagnostic.<id>.severity = <level>` lines; the first one of an id wins, as the files are read in order. */
  private static readEditorConfig(text: string): Map<string, LinterSetting> {
    const settings = new Map<string, LinterSetting>();

    for (const line of text.split(/\r?\n/)) {
      const match = /^\s*dotnet_diagnostic\.([A-Za-z0-9_]+)\.severity\s*=\s*([a-z]+)\s*$/i.exec(line);
      const setting = match ? LinterRules.LEVELS[(match[2] ?? "").toLowerCase()] : undefined;

      if (match?.[1] && setting !== undefined) {
        settings.set(match[1].toUpperCase(), setting);
      }
    }

    return settings;
  }

  /** The ESLint name of an Oxlint rule: `eslint/no-eval` → `no-eval`, `typescript/x` → `@typescript-eslint/x`. */
  private static eslintName(name: string): string {
    if (name.startsWith("eslint/")) {
      return name.slice("eslint/".length);
    }

    return name.startsWith("typescript/") ? `@typescript-eslint/${name.slice("typescript/".length)}` : name;
  }

  private static field(value: unknown, key: string): unknown {
    return typeof value === "object" && value !== null ? new Map(Object.entries(value)).get(key) : undefined;
  }
}
