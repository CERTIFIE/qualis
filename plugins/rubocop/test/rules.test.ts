import { describe, expect, it } from "vitest";
import { RULES as RUBY_RULES } from "../../ruby/src/rules.js";
import { COPS } from "../src/cop.js";
import { CRITICAL, CWE, LINT_SMELLS, OVERLAPS, RAILS_BUGS, TEST_COPS, VULNERABILITIES } from "../src/cop-facts.js";
import { RULE_OF, RULES } from "../src/rules.js";

const rule = (cop: string) => RULES.find((r) => r.id === RULE_OF.get(cop));

describe("the rules of the RuboCop pack", () => {
  it("are one for each cop, with an id of its own", () => {
    expect(RULES).toHaveLength(COPS.length);
    expect(new Set(RULES.map((r) => r.id)).size).toBe(COPS.length);
    expect([...RULE_OF.keys()]).toEqual(COPS.map((cop) => cop.name));
  });

  it.each([
    ["Lint/UselessRuby2Keywords", "rubocop:lint-useless-ruby2-keywords"],
    ["Rails/SquishedSQLHeredocs", "rubocop:rails-squished-sql-heredocs"],
    ["Security/JSONLoad", "rubocop:security-json-load"],
    ["Rails/I18nLazyLookup", "rubocop:rails-i18n-lazy-lookup"],
  ])("name %s as %s", (cop, id) => {
    expect(RULE_OF.get(cop)).toBe(id);
  });

  it("have the kind of what the cop finds", () => {
    expect(rule("Security/Open")).toMatchObject({ type: "vulnerability", severity: "critical" });
    expect(rule("Security/JSONLoad")).toMatchObject({ type: "vulnerability", severity: "major" });
    expect(rule("Rails/OutputSafety")).toMatchObject({ type: "security-hotspot" });
    expect(rule("Lint/UnreachableCode")).toMatchObject({ type: "bug", tags: ["rubocop", "cwe-561"] });
    expect(rule("Lint/UselessAssignment")).toMatchObject({ type: "code-smell" });
    expect(rule("Rails/NotNullColumn")).toMatchObject({ type: "bug", tags: ["rubocop", "rubocop-rails"] });
    expect(rule("Performance/Sum")).toMatchObject({ type: "code-smell", severity: "minor" });
    expect(rule("Rails/FreezeTime")).toMatchObject({ scope: "test" });
  });

  it("link the page of the cop", () => {
    expect(rule("Rails/FindEach")?.references[0]?.url).toBe(
      "https://docs.rubocop.org/rubocop-rails/cops_rails.html#railsfindeach",
    );
  });

  it("are off when RuboCop or Qualis says so, and replace the rule of the Ruby plugin that reads the same files", () => {
    expect(rule("Lint/Loop")?.enabledByDefault).toBe(true);
    expect(rule("Lint/NumberConversion")?.enabledByDefault).toBe(false);

    expect(rule("Lint/EnsureReturn")).toMatchObject({
      enabledByDefault: false,
      supersedes: ["ruby:no-return-in-ensure"],
    });

    expect(rule("Lint/Debugger")?.supersedes).toBeUndefined();
  });

  it("overlap only with rules that exist, and say so for cops that exist", () => {
    const known = new Set(COPS.map((cop) => cop.name));
    const facts = [LINT_SMELLS, RAILS_BUGS, TEST_COPS, VULNERABILITIES, CRITICAL].flatMap((set) => [...set]);
    const ruby = new Map(RUBY_RULES.map(({ definition }) => [definition.id, definition.languages]));

    expect([...facts, ...Object.keys(CWE), ...Object.keys(OVERLAPS)].filter((name) => !known.has(name))).toEqual([]);

    expect(
      Object.values(OVERLAPS).filter(({ rule: id, templates = false }) => ruby.get(id)?.includes("erb") !== templates),
    ).toEqual([]);
  });
});
