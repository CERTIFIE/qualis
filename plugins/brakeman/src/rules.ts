import type { RuleDefinition } from "@qualis/plugin-api";
import { BRAKEMAN, cwe } from "./references.js";
import { WARNING_RULES, type WarningRule } from "./warning-rules.js";

const EFFORT_MINUTES = 30;

function define(rule: WarningRule): RuleDefinition {
  const { key, name, description, rationale, severity, type = "vulnerability", optional, supersedes } = rule;
  const weaknesses = rule.cwe.map(cwe);

  return {
    id: `brakeman:${key}`,
    name,
    languages: ["ruby", "erb"],
    type,
    severity,
    tags: ["brakeman", "rails", ...weaknesses.map((weakness) => weakness.id.toLowerCase())],
    enabledByDefault: !optional,
    effortMinutes: EFFORT_MINUTES,
    description,
    rationale,
    references: [BRAKEMAN, ...weaknesses],
    ...(supersedes && { supersedes }),
  };
}

export const RULES: readonly RuleDefinition[] = WARNING_RULES.map(define);

/** The id of the rule of each check of Brakeman. */
export const RULE_OF: ReadonlyMap<string, string> = new Map(
  WARNING_RULES.flatMap(({ key, checks }) => checks.split(" ").map((check) => [check, `brakeman:${key}`] as const)),
);

/** The rules on the checks that Brakeman runs only when asked. */
export const OPTIONAL_RULES: ReadonlySet<string> = new Set(
  WARNING_RULES.filter((rule) => rule.optional).map(({ key }) => `brakeman:${key}`),
);
