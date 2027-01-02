import js from "@eslint/js";
import type { Linter } from "eslint";
import { builtinRules } from "eslint/use-at-your-own-risk";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";
import type { RuleDefinition } from "@qualis/plugin-api";
import { BUG_EXTRAS, MAINTAINABILITY_EXTRAS, REACT_EXTRAS, type ExtraRules } from "./extra-rules.js";
import {
  BUGS,
  CWE,
  DOCUMENTED_AT,
  EQUIVALENT,
  PARTIAL,
  PRODUCTION_ONLY,
  SMELL_PROBLEMS,
  VULNERABILITIES,
} from "./rule-facts.js";

type RuleMap = Record<string, Linter.RuleEntry>;

/** The rules of several configurations together: the last one that sets a rule wins. */
const collect = (configs: readonly { rules?: object }[]): RuleMap =>
  Object.fromEntries(configs.flatMap(({ rules }) => Object.entries((rules ?? {}) as RuleMap)));

function isOn(entry: Linter.RuleEntry | undefined): entry is Linter.RuleEntry {
  const level = Array.isArray(entry) ? entry[0] : entry;

  return level !== undefined && level !== "off" && level !== 0;
}

const TS_PREFIX = "@typescript-eslint/";

export const REACT_PREFIX = "react-hooks/";

/** The projects the rules come from, by the prefix of their names; ESLint has none. */
const SOURCES = [
  { prefix: TS_PREFIX, key: "ts-", project: "typescript-eslint" },
  { prefix: REACT_PREFIX, key: "react-hooks-", project: "eslint-plugin-react-hooks" },
  { prefix: "", key: "", project: "ESLint" },
] as const;

const sourceOf = (name: string) => SOURCES.find(({ prefix }) => name.startsWith(prefix)) ?? SOURCES[2];

const tsRecommended = collect(tseslint.configs.recommendedTypeChecked);
const tsStrict = collect(tseslint.configs.strictTypeChecked);

/** The rules Qualis adds to the sets its authors recommend. */
const EXTRAS: ExtraRules = { ...BUG_EXTRAS, ...MAINTAINABILITY_EXTRAS, ...REACT_EXTRAS };

/** Core rules typescript-eslint turns off on TypeScript files (the compiler checks them) or has its own version of. */
export const CORE_OFF_FOR_TS = new Set([
  ...Object.entries({ ...tsStrict, ...tsRecommended })
    .filter(([name, entry]) => !name.startsWith(TS_PREFIX) && !isOn(entry))
    .map(([name]) => name),
  ...Object.keys(EXTRAS)
    .filter((name) => name.startsWith(TS_PREFIX))
    .map((name) => name.slice(TS_PREFIX.length)),
]);

/** Security-relevant core rules added to the recommended set. */
const SECURITY_EXTRAS = ["no-eval", "no-implied-eval", "no-new-func"];

const coreEnabled: RuleMap = {
  ...js.configs.recommended.rules,
  ...Object.fromEntries(Object.entries(tsRecommended).filter(([n, e]) => !n.startsWith(TS_PREFIX) && isOn(e))),
  ...Object.fromEntries(SECURITY_EXTRAS.map((n) => [n, "error"])),
};

export interface WrappedRule {
  definition: RuleDefinition;
  /** Name of the rule inside ESLint (`no-eval`, `@typescript-eslint/no-floating-promises`). */
  eslintName: string;
  /** ESLint configuration entry (severity and options) used when the rule is enabled. */
  entry: Linter.RuleEntry;
  typescriptOnly: boolean;
  requiresTypeChecking: boolean;
}

interface RuleMeta {
  type?: "problem" | "suggestion" | "layout";
  docs?: { description?: string; url?: string; requiresTypeChecking?: boolean };
}

type RuleKind = "vulnerability" | "bug" | "layout" | "smell";

/** What a rule is reported as, by its kind. */
const KINDS = {
  vulnerability: { type: "vulnerability", severity: "critical", effortMinutes: 30 },
  bug: { type: "bug", severity: "major", effortMinutes: 10 },
  layout: { type: "code-smell", severity: "info", effortMinutes: 1 },
  smell: { type: "code-smell", severity: "minor", effortMinutes: 5 },
} as const satisfies Record<RuleKind, Pick<RuleDefinition, "type" | "severity" | "effortMinutes">>;

function kindOf(key: string, meta: RuleMeta): RuleKind {
  if (VULNERABILITIES.has(key)) {
    return "vulnerability";
  }

  if (BUGS.has(key) || (meta.type === "problem" && !SMELL_PROBLEMS.test(key))) {
    return "bug";
  }

  return meta.type === "layout" ? "layout" : "smell";
}

/** What the rationale says of the Qualis rule that detects the same problem. */
function overlapText(equivalent: string | undefined, canSupersede: boolean, project: string): string {
  if (!equivalent) {
    return "";
  }

  return canSupersede
    ? `When this rule is enabled it replaces \`${equivalent}\`, which detects the same problem.`
    : `It overlaps with \`${equivalent}\`, so it is disabled by default; enable it instead of that rule if you prefer the ${project} implementation.`;
}

function wrap(eslintName: string, meta: RuleMeta, entry: Linter.RuleEntry, enabledByDefault: boolean): WrappedRule {
  const typescriptOnly = eslintName.startsWith(TS_PREFIX);
  const requiresTypeChecking = Boolean(meta.docs?.requiresTypeChecking);
  const { prefix, key: start, project } = sourceOf(eslintName);
  const key = `${start}${eslintName.slice(prefix.length)}`;
  const text = (meta.docs?.description ?? eslintName).replace(/\.$/, "");
  const description = text.charAt(0).toUpperCase() + text.slice(1);
  const { type, severity, effortMinutes } = KINDS[kindOf(key, meta)];
  const weaknesses = CWE[key] ?? [];
  const classified =
    weaknesses.length > 0
      ? `MITRE classifies the underlying weakness as ${weaknesses.map((r) => r.id).join(", ")}. `
      : "";
  const equivalent = EQUIVALENT[key];
  // An ESLint rule replaces the equivalent Qualis rule only when it runs on every
  // file that rule covers; otherwise it starts disabled to avoid duplicate issues.
  const canSupersede =
    equivalent !== undefined && !typescriptOnly && !CORE_OFF_FOR_TS.has(eslintName) && !PARTIAL.has(key);
  const definition: RuleDefinition = {
    id: `eslint:${key}`,
    name: description.replace(/`/g, ""),
    languages: typescriptOnly ? ["typescript"] : ["typescript", "javascript"],
    type,
    severity,
    tags: [
      "eslint",
      ...(typescriptOnly ? ["typescript-eslint"] : []),
      ...(prefix === REACT_PREFIX ? ["react"] : []),
      ...(requiresTypeChecking ? ["type-aware"] : []),
      ...weaknesses.map((r) => r.id.toLowerCase()),
    ],
    enabledByDefault: enabledByDefault && (equivalent === undefined || canSupersede),
    equivalents: { eslint: [eslintName] },
    ...(PRODUCTION_ONLY.has(key) && { scope: "main" }),
    effortMinutes,
    description: `${description}. Runs the \`${eslintName}\` rule of ${project} unchanged.`,
    rationale: `This rule is defined and maintained by the ${project} project, which documents the problem it detects, its options and examples on the linked page. ${classified}${overlapText(equivalent, canSupersede, project)}`,
    references: [
      {
        publisher: project,
        title: `${eslintName}: ${description}`,
        url: DOCUMENTED_AT[key] ?? meta.docs?.url ?? "https://eslint.org/docs/latest/rules/",
      },
      ...weaknesses,
    ],
    ...(canSupersede && { supersedes: [equivalent] }),
  };

  if (requiresTypeChecking) {
    definition.exceptions =
      "Requires type information: it runs only when the project has a tsconfig.json (or `typeChecked` is enabled) and the file belongs to a TypeScript project.";
  }

  return { definition, eslintName, entry, typescriptOnly, requiresTypeChecking };
}

/** The rules of a plugin, which its public types can leave out. */
function pluginRules(plugin: object): Record<string, { meta: RuleMeta }> {
  const hasRules = (value: object): value is { rules: Record<string, { meta: RuleMeta }> } => "rules" in value;

  return hasRules(plugin) ? plugin.rules : {};
}

/** A rule to wrap, its ESLint entry and whether it is on by default. */
type Wanted = [name: string, entry: Linter.RuleEntry, enabledByDefault: boolean];

/** What its project says of a rule. */
function metaOf(name: string, tsRules: ReturnType<typeof pluginRules>): RuleMeta | undefined {
  const { prefix } = sourceOf(name);
  const own = name.slice(prefix.length);

  if (prefix === TS_PREFIX) {
    return tsRules[own]?.meta;
  }

  return prefix === REACT_PREFIX ? pluginRules(reactHooks)[own]?.meta : builtinRules.get(name)?.meta;
}

function buildRules(): WrappedRule[] {
  const tsRules = pluginRules(tseslint.plugin);
  const wanted: Wanted[] = [
    ...Object.entries(coreEnabled).map(([name, entry]): Wanted => [name, entry, true]),
    ...Object.entries(tsStrict)
      .filter(([name, entry]) => name.startsWith(TS_PREFIX) && isOn(entry))
      .map(([name, entry]): Wanted => {
        const recommended = tsRecommended[name];

        return isOn(recommended) ? [name, recommended, true] : [name, entry, false];
      }),
    ...Object.entries(EXTRAS).map(([name, { entry, enabledByDefault }]): Wanted => [name, entry, enabledByDefault]),
  ];

  return wanted
    .flatMap(([name, entry, enabledByDefault]) => {
      const meta = metaOf(name, tsRules);

      return meta && isOn(entry) ? [wrap(name, meta, entry, enabledByDefault)] : [];
    })
    .sort((a, b) => (a.definition.id < b.definition.id ? -1 : 1));
}

export const RULES: WrappedRule[] = buildRules();
export const BY_ESLINT_NAME = new Map(RULES.map((r) => [r.eslintName, r]));
