import type { RuleDefinition } from "@qualis/plugin-api";
import { COPS, type Cop } from "./cop.js";
import { CRITICAL, CWE, LINT_SMELLS, OVERLAPS, RAILS_BUGS, TEST_COPS, VULNERABILITIES } from "./cop-facts.js";

type Kind = Pick<RuleDefinition, "type" | "severity" | "effortMinutes">;

const CRITICAL_VULNERABILITY: Kind = { type: "vulnerability", severity: "critical", effortMinutes: 30 };
const VULNERABILITY: Kind = { type: "vulnerability", severity: "major", effortMinutes: 30 };
const HOTSPOT: Kind = { type: "security-hotspot", severity: "major", effortMinutes: 15 };
const BUG: Kind = { type: "bug", severity: "major", effortMinutes: 10 };
const SMELL: Kind = { type: "code-smell", severity: "minor", effortMinutes: 5 };

/** What a cop is reported as. */
function kindOf(name: string): Kind {
  if (VULNERABILITIES.has(name)) {
    return CRITICAL.has(name) ? CRITICAL_VULNERABILITY : VULNERABILITY;
  }

  if (name === "Rails/OutputSafety") {
    return HOTSPOT;
  }

  const isBug = name.startsWith("Lint/") ? !LINT_SMELLS.has(name) : RAILS_BUGS.has(name);

  return isBug ? BUG : SMELL;
}

/** `Lint/UselessRuby2Keywords` → `lint-useless-ruby2-keywords`, `Rails/SquishedSQLHeredocs` → `rails-squished-sql-heredocs`. */
const keyOf = (name: string): string =>
  name
    .replace("/", "-")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1-$2")
    .toLowerCase();

/** The page of a cop in the documentation of its gem. */
function pageOf({ gem, name }: Cop): string {
  const [department = ""] = name.toLowerCase().split("/");

  return `https://docs.rubocop.org/${gem}/cops_${department}.html#${name.toLowerCase().replace("/", "")}`;
}

/** What the rationale says of the Qualis rule that detects the same problem. */
function overlapText(name: string): string {
  const overlap = OVERLAPS[name];

  if (!overlap) {
    return "";
  }

  return overlap.templates
    ? ` It overlaps with \`${overlap.rule}\`, which also reads the ERB templates, so it is disabled by default.`
    : ` It overlaps with \`${overlap.rule}\`, so it is disabled by default; when it is enabled it replaces that rule.`;
}

/** What the cops of an extension need. */
const NEEDS: Readonly<Record<string, string>> = {
  "rubocop-rails": "Needs the gem `rubocop-rails`, and looks only at the files of a Ruby on Rails application.",
  "rubocop-performance": "Needs the gem `rubocop-performance`.",
};

function define(cop: Cop): RuleDefinition {
  const { name, gem, description, onByDefault } = cop;
  const overlap = OVERLAPS[name];
  const weakness = CWE[name];
  const needs = NEEDS[gem];

  return {
    id: `rubocop:${keyOf(name)}`,
    name: (description.split(/\. (?=[A-Z`])/)[0] ?? description).replaceAll("`", ""),
    languages: ["ruby"],
    ...kindOf(name),
    tags: ["rubocop", ...(gem === "rubocop" ? [] : [gem]), ...(weakness ? [weakness.id.toLowerCase()] : [])],
    enabledByDefault: onByDefault && !overlap,
    description: `${description}. Runs the \`${name}\` cop of RuboCop unchanged.`,
    rationale: `This cop is defined and maintained by the RuboCop project, which documents the problem it detects, its options and examples on the linked page.${overlapText(name)}`,
    ...(needs && { exceptions: needs }),
    references: [{ publisher: "RuboCop", title: name, url: pageOf(cop) }, ...(weakness ? [weakness] : [])],
    ...(overlap && !overlap.templates && { supersedes: [overlap.rule] }),
    ...(TEST_COPS.has(name) && { scope: "test" }),
  };
}

export const RULES: readonly RuleDefinition[] = COPS.map(define);

/** The cop of each rule, by the id of the rule. */
export const COP_OF: ReadonlyMap<string, Cop> = new Map(
  COPS.map((cop, index) => [RULES[index]?.id ?? "", cop] as const),
);

/** The id of the rule of a cop, by its name. */
export const RULE_OF: ReadonlyMap<string, string> = new Map([...COP_OF].map(([id, cop]) => [cop.name, id]));
