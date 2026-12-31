// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { DemoUi } from "./kit/demo-ui.ts";
import { card, linkOf, pageText, props, show, textOf, type Query } from "./kit/screen.tsx";

vi.mock("next/navigation", async () => (await import("./kit/navigation.ts")).navigation);
vi.mock("next/headers", async () => (await import("./kit/headers.ts")).headers);

let demo: DemoUi;
let list: typeof import("../app/p/[project]/rules/page");
let detail: typeof import("../app/p/[project]/rules/[rule]/page");

beforeAll(async () => {
  demo = await DemoUi.start();
  list = await import("../app/p/[project]/rules/page");
  detail = await import("../app/p/[project]/rules/[rule]/page");
});

afterAll(() => demo.stop());

const openList = async (query?: Query) => show(await list.default(props({ project: "web-shop" }, query)));

const openRule = async (rule: string) =>
  show(await detail.default(props({ project: "web-shop", rule: encodeURIComponent(rule) })));

/** The rules listed, without the header of the table. */
const rows = () => screen.queryAllByRole("row").slice(1);

describe("the list of the rules", () => {
  it("shows the first hundred", async () => {
    await openList();

    expect(pageText()).toContain("110 active rules");
    expect(rows()).toHaveLength(100);
  });

  it.each<[Query, number]>([
    [{ plugin: "typescript" }, 9],
    [{ plugin: "external" }, 1],
    [{ type: "bug" }, 2],
    [{ with: "1" }, 10],
    [{ q: "EVAL" }, 1],
    [{ plugin: "demo", type: "bug" }, 0],
  ])("is narrowed by %o", async (query, count) => {
    await openList(query);

    expect(rows()).toHaveLength(count);
  });

  it("says what a rule finds, how grave it is and how often it was found", async () => {
    await openList({ q: "no-eval" });

    expect(textOf(rows()[0])).toContain("Rule no evaltypescript:no-eval");
    expect(textOf(rows()[0])).toContain("supersedes 1");
    expect(textOf(rows()[0])).toMatch(/HotspotCriticaltypescript10min5$/);
    expect(linkOf("Rule no eval")).toBe("/p/web-shop/rules/typescript%3Ano-eval");
  });
});

describe("the page of a rule", () => {
  it("explains the rule with its examples, equivalents and references", async () => {
    await openRule("typescript:no-weak-hash");

    expect(pageText()).toContain("Checksums of files are not reported.");
    expect(pageText()).toContain('createHash("md5");');
    expect(pageText()).toContain('createHash("sha256");');
    expect(textOf(card("Equivalent rules"))).toMatch(/\.NET analyzersCA5350CA5351ESLint, Oxlintno-weak-hashotherX1$/);
    expect(textOf(card("Supersession"))).toContain("typescript:old-hash");
    expect(linkOf(/About typescript:no-weak-hash/)).toBe("https://example.com/rule");
  });

  it("lists its issues, with links to the lines", async () => {
    await openRule("typescript:no-weak-hash");
    const issues = card("Issues of this rule");

    expect(within(issues).getAllByRole("link", { name: /^Remove value/ })).toHaveLength(4);
    expect(linkOf(/^All/, issues)).toBe("/p/web-shop/issues?rule=typescript%3Ano-weak-hash");
  });

  it("shows the parameters, the changed ones marked, and a severity that is not the default", async () => {
    await openRule("typescript:cognitive-complexity");

    expect(rows().map(textOf)).toEqual([
      expect.stringMatching(/^maxThe highest complexity allowed\.integer15 ?10 ?changed$/),
      expect.stringMatching(/^countNestedCounts nested functions\.booleantruetrue$/),
    ]);

    expect(pageText()).toContain("(default Critical)");
    expect(pageText()).toContain("This rule publishes no examples.");
  });

  it("names the tool of an imported rule", async () => {
    await openRule("external:semgrep:sql");

    expect(textOf(card("Details"))).toContain("Semgrep · imported report");
  });

  it("says that a rule did not run, and which one replaced it", async () => {
    await openRule("typescript:old-hash");

    expect(pageText()).toContain("Rule not active in this analysis");
    expect(linkOf("typescript:no-weak-hash")).toBe("/p/web-shop/rules/typescript%3Ano-weak-hash");
  });
});
