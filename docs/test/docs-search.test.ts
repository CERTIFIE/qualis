import { describe, expect, it } from "vitest";
import type { DocsSearchEntry } from "../types/docs-data.ts";
import { DocsSearch } from "../lib/docs-search.ts";

const entry = (title: string, text = "", kind: DocsSearchEntry["kind"] = "page"): DocsSearchEntry => ({
  kind,
  section: "Concepts",
  title,
  slug: title.toLowerCase().replaceAll(/\s+/g, "-"),
  text,
});

describe("DocsSearch", () => {
  const search = new DocsSearch([
    entry("Quality gate", "conditions on new code"),
    entry("Coverage and tests", "lcov cobertura opencover junit"),
    entry("New code", "reference branch"),
    entry("No eval", "typescript:no-eval", "rule"),
  ]);

  it("finds the entries that contain every word, title matches first", () => {
    expect(search.find("new code").map((h) => h.title)).toEqual(["New code", "Quality gate"]);
    expect(search.find("JUnit").map((h) => h.title)).toEqual(["Coverage and tests"]);
    expect(search.find("gate sarif")).toEqual([]);
  });

  it("lists the pages, not the rules, for an empty query", () => {
    expect(search.find("  ").map((h) => h.title)).toEqual(["Quality gate", "Coverage and tests", "New code"]);
  });

  it("returns at most its limit", () => {
    expect(
      new DocsSearch(
        Array.from({ length: 20 }, (_, i) => entry(`Rule ${i}`)),
        8,
      ).find("rule"),
    ).toHaveLength(8);
  });
});
