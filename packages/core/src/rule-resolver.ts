import type {
  ActiveRule,
  IssueType,
  PluginManifest,
  RuleDefinition,
  RuleScope,
  RuleSetting,
  Severity,
} from "@qualis/schema";
import type { LinterRules } from "./linters/linter-rules.js";
import type { RuleResolution } from "./rule-resolution.js";

type ParamValue = number | string | boolean;

/** How one rule runs: the `rules` setting of the configuration over the project's linter over the defaults. */
type RuleChoice = {
  enabled: boolean;
  severity: Severity;
  params: Record<string, unknown>;
  scope: RuleScope;
  exclude?: string[];
};

/** Which rules run, and how: the plugins' rule definitions with the configuration and the project's linter. */
export class RuleResolver {
  /** Scope of a rule that does not declare one: bugs everywhere, the other types on production code only. */
  static defaultScope(type: IssueType): RuleScope {
    return type === "bug" ? "all" : "main";
  }

  /**
   * Combines plugin rule definitions with the `rules` section of the configuration and, for the rules it does not set,
   * the settings of the project's linter: where a Qualis rule overlaps a rule of the linter, the linter decides.
   */
  static resolve(
    manifests: PluginManifest[],
    settings: Record<string, RuleSetting>,
    linters?: LinterRules,
  ): RuleResolution {
    const active = new Map<string, ActiveRule>();
    const excludes = new Map<string, string[]>();
    const warnings: string[] = [];

    for (const manifest of manifests) {
      for (const rule of manifest.rules) {
        const choice = RuleResolver.choiceOf(rule, settings[rule.id], linters);

        if (choice.exclude) {
          excludes.set(rule.id, choice.exclude);
        }

        if (choice.enabled) {
          active.set(rule.id, {
            ...rule,
            severity: choice.severity,
            plugin: manifest.id,
            defaultSeverity: rule.severity,
            paramValues: RuleResolver.paramValuesOf(rule, choice.params, warnings),
            scope: choice.scope,
          });
        }
      }
    }

    warnings.push(...RuleResolver.unreadWarnings(manifests, settings, linters));

    const known = new Set(manifests.flatMap((m) => m.rules.map((r) => r.id)));

    for (const id of Object.keys(settings)) {
      if (!known.has(id) && !id.startsWith("external:") && !id.startsWith("dependencies:")) {
        warnings.push(`Unknown rule "${id}" in configuration`);
      }
    }

    return { active, excludes, warnings };
  }

  private static checkParam(type: string, value: unknown): value is ParamValue {
    switch (type) {
      case "integer":
        return typeof value === "number" && Number.isInteger(value);
      case "number":
        return typeof value === "number" && Number.isFinite(value);
      case "string":
        return typeof value === "string";
      case "boolean":
        return typeof value === "boolean";
      default:
        return false;
    }
  }

  private static choiceOf(rule: RuleDefinition, setting: RuleSetting | undefined, linters?: LinterRules): RuleChoice {
    const followed = setting === undefined ? linters?.follow(rule) : null;
    const base: RuleChoice = {
      enabled: followed ? followed.enabled : rule.enabledByDefault,
      severity: followed ? followed.severity : rule.severity,
      params: {},
      scope: rule.scope ?? RuleResolver.defaultScope(rule.type),
    };

    if (setting === undefined) {
      return base;
    }

    if (setting === "off" || setting === "on") {
      return { ...base, enabled: setting === "on" };
    }

    if (typeof setting === "string") {
      return { ...base, enabled: true, severity: setting };
    }

    return {
      enabled: setting.enabled ?? true,
      severity: setting.severity ?? base.severity,
      params: setting.params ?? {},
      scope: setting.scope ?? base.scope,
      ...(setting.exclude?.length && { exclude: setting.exclude }),
    };
  }

  /** The parameter values of a rule: its defaults, replaced by the configured values of the right type. */
  private static paramValuesOf(rule: RuleDefinition, params: Record<string, unknown>, warnings: string[]) {
    const paramValues: Record<string, ParamValue> = {};

    for (const def of rule.params ?? []) {
      paramValues[def.name] = def.default;
    }

    for (const [name, value] of Object.entries(params)) {
      const def = rule.params?.find((p) => p.name === name);

      if (!def) {
        warnings.push(`Rule ${rule.id} has no parameter "${name}"; ignored`);
      } else if (RuleResolver.checkParam(def.type, value)) {
        paramValues[name] = value;
      } else {
        warnings.push(`Rule ${rule.id}: parameter "${name}" must be of type ${def.type}; default used`);
      }
    }

    return paramValues;
  }

  /** The warnings for the linter configurations that could not be read, with the rules that did not run because of it. */
  private static unreadWarnings(
    manifests: PluginManifest[],
    settings: Record<string, RuleSetting>,
    linters?: LinterRules,
  ) {
    if (!linters) {
      return [];
    }

    const unread = new Map<string, number>();

    for (const rule of manifests.flatMap((m) => m.rules)) {
      const decision = settings[rule.id] === undefined && rule.enabledByDefault ? linters.decide(rule) : null;

      if (decision?.setting === null) {
        unread.set(decision.file, (unread.get(decision.file) ?? 0) + 1);
      }
    }

    return [...unread].map(([file, count]) => linters.unreadWarning(file, count));
  }
}
