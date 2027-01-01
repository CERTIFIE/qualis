import type { Node } from "web-tree-sitter";
import { REF } from "../../references.js";
import { LANGUAGES, type Rule } from "../../rule.js";
import { namedChildrenOf } from "../../syntax.js";
import { callOf, constantName, option } from "../expressions.js";

/** The regular expression that a validation of the format asks for. */
function formatPattern(node: Node): Node | undefined {
  const { receiver, name, args } = callOf(node);

  if (receiver !== null) {
    return undefined;
  }

  if (name === "validates_format_of") {
    return option(args, "with");
  }

  const format = name === "validates" ? option(args, "format") : undefined;

  return format?.type === "hash" ? option([format], "with") : format;
}

/** Whether a regular expression starts with `^` or ends with `$`, which match at each line. */
function hasLineAnchors(regex: Node): boolean {
  const parts = namedChildrenOf(regex).map((part) => part.text);
  const last = parts.at(-1) ?? "";

  // The \$ of an escaped dollar is a part of its own.
  return (parts[0] ?? "").startsWith("^") || (last.endsWith("$") && !last.endsWith("\\$"));
}

export const railsAnchoredFormat: Rule = {
  definition: {
    id: "ruby:rails-anchored-format",
    name: "Format validations should match the whole text",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "major",
    tags: ["rails", "regex", "cwe-777"],
    enabledByDefault: true,
    effortMinutes: 5,
    description:
      "Reports `validates … format:` and `validates_format_of` with a regular expression that uses `^` or `$`.",
    rationale:
      "In Ruby `^` and `$` match the start and the end of a line, not of the text: `javascript:alert(1)` followed by a new line and a valid address passes the check (CWE-777). `\\A` and `\\z` match the whole text.",
    noncompliantExample: "validates :website, format: { with: /^https:\\/\\/.+$/, multiline: true }",
    compliantExample: "validates :website, format: { with: /\\Ahttps:\\/\\/.+\\z/ }",
    references: [REF.railsRegex, REF.rubyRegex, REF.cwe777],
  },
  visit(node, ctx) {
    const pattern = node.type === "call" ? formatPattern(node) : undefined;

    if (pattern?.type === "regex" && hasLineAnchors(pattern)) {
      ctx.report(pattern, "Use \\A and \\z: ^ and $ match at every line of the text.");
    }
  },
};

const SKIPPING = new Set([
  "update_attribute",
  "update_attribute!",
  "update_column",
  "update_columns",
  "update_all",
  "insert",
  "insert!",
  "insert_all",
  "insert_all!",
  "upsert",
  "upsert_all",
  "toggle!",
  "increment!",
  "decrement!",
  "update_counters",
]);

/** `insert` and `insert!` are also methods of arrays and texts: only a model, a constant, counts. */
const ON_MODELS = new Set(["insert", "insert!", "upsert"]);

function skipsValidations(node: Node): boolean {
  const { receiver, name = "", args } = callOf(node);

  if (name === "save" || name === "save!") {
    return option(args, "validate")?.type === "false";
  }

  return SKIPPING.has(name) && (!ON_MODELS.has(name) || constantName(receiver) !== undefined);
}

export const railsNoSkippedValidations: Rule = {
  definition: {
    id: "ruby:rails-no-skipped-validations",
    name: "Records should be saved with their validations",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "minor",
    tags: ["rails", "active-record"],
    enabledByDefault: false,
    effortMinutes: 15,
    description:
      "Reports the methods that write to the database without validations, such as `update_column`, `update_all`, `insert_all`, `toggle!` and `save(validate: false)`.",
    rationale:
      "These methods can save a record that the model considers invalid. The Rails guide lists them and asks to use them with caution. They are the right tool for bulk updates and migrations, so the rule is off by default.",
    noncompliantExample: "user.update_column(:email, email)",
    compliantExample: "user.update!(email: email)",
    references: [REF.railsSkippedValidations],
  },
  visit(node, ctx) {
    if (node.type === "call" && skipsValidations(node)) {
      const method = node.childForFieldName("method") ?? node;

      ctx.report(method, `"${method.text}" skips the validations; use update or save if the record must be valid.`);
    }
  },
};
