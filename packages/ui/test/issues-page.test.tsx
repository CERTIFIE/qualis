// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { DemoUi } from "./kit/demo-ui.ts";
import { linkOf, pageText, props, show, textOf, type Query } from "./kit/screen.tsx";

vi.mock("next/navigation", async () => (await import("./kit/navigation.ts")).navigation);
vi.mock("next/headers", async () => (await import("./kit/headers.ts")).headers);

let demo: DemoUi;
let page: typeof import("../app/p/[project]/issues/page");

beforeAll(async () => {
  demo = await DemoUi.start();
  page = await import("../app/p/[project]/issues/page");
});

afterAll(() => demo.stop());

const open = async (query?: Query, project = "web-shop") => show(await page.default(props({ project }, query)));
const rows = () => [...document.querySelectorAll<HTMLElement>("[data-slot=issue]")];
const facets = () => screen.getByRole("complementary", { name: "Filters" });
const queryOf = (href: string | null) => Object.fromEntries(new URL(href ?? "", "http://localhost").searchParams);

describe("the list of the issues", () => {
  it("shows forty of them by file, and the rest when asked", async () => {
    await open();

    expect(pageText()).toContain("51 issues · 13h 4min effort");
    expect(rows()).toHaveLength(40);
    expect(textOf(document.querySelector("[data-slot=issue-file]"))).toContain("index.ts1 issue");

    const more = linkOf(/^Show 11 more/);

    expect(more).toBe("/p/web-shop/issues?n=80");
    await open(queryOf(more));
    expect(rows()).toHaveLength(51);
    expect(linkOf(/^Show/)).toBeNull();
  });

  it("says what each issue is and links its place and its rule", async () => {
    await open({ file: "src/cart/total.ts", type: "security-hotspot" });
    const [row = document.body] = rows();

    expect(rows()).toHaveLength(1);
    expect(textOf(row)).toContain("eval runs any text it is given.CriticalHotspotNewtypescript:no-evalL18 10min");

    expect(linkOf(/^eval runs/, row)).toMatch(
      /^\/p\/web-shop\/file\?path=src%2Fcart%2Ftotal\.ts&issue=\w+&from=issues$/,
    );

    expect(linkOf("typescript:no-eval", row)).toBe("/p/web-shop/rules/typescript%3Ano-eval");
  });

  it("can be sorted by severity and by effort, with the path on each row", async () => {
    await open({ sort: "severity" });
    expect(textOf(rows()[0])).toContain("Blocker");
    expect(textOf(rows()[0])).toContain("src/api/session.ts:1");

    await open({ sort: "effort" });
    expect(textOf(rows()[0])).toContain("1h");
  });

  it("keeps the analysis in its links", async () => {
    const a = "web-shop-2026-11-10T10:00:00.000Z";

    await open({ a });
    expect(queryOf(linkOf(/^Bug/, facets()))).toEqual({ a, type: "bug" });
  });
});

describe("the filters", () => {
  it("add up, count what each one would leave and can be taken away one by one", async () => {
    await open({ type: "bug", severity: "minor" });

    expect(pageText()).toContain("6 issues · 1h effort");
    expect(textOf(within(facets()).getByRole("link", { name: /^Code smell/ }))).toBe("Code smell12");
    expect(linkOf("Bug")).toBe("/p/web-shop/issues?severity=minor");
    expect(linkOf("Clear all")).toBe("/p/web-shop/issues");
    expect(linkOf(/^Vulnerability/, facets())).toBe("/p/web-shop/issues?type=bug%2Cvulnerability&severity=minor");
  });

  it("start again from the first issues", async () => {
    await open({ n: "80" });

    expect(queryOf(linkOf(/^Bug/, facets()))).toEqual({ type: "bug" });
  });

  it("show the new code only", async () => {
    await open({ new: "1" });

    expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("true");
    expect(rows()).toHaveLength(3);
    expect(rows().every((row) => textOf(row).includes("New"))).toBe(true);
  });

  it("have no new code to show without a reference", async () => {
    await open({ new: "1" }, "platform-api");

    expect(screen.getByRole("switch").getAttribute("aria-disabled")).toBe("true");
    expect(rows()).toHaveLength(2);
  });

  it("list the rules and files a search finds, and always the chosen ones", async () => {
    await open({ rq: "eval", rule: "typescript:no-empty", fq: "page-3" });
    const names = within(facets())
      .getAllByRole("link", { name: /typescript:|page-/ })
      .map(textOf);

    expect(names).toEqual(["typescript:no-eval5", "typescript:no-empty6", "page-3.ts1"]);
  });

  it("say when nothing is left, and when there was nothing", async () => {
    await open({ q: "zzzz" });
    expect(pageText()).toContain("No issues match these filters");
    expect(linkOf("Clear all filters")).toBe("/p/web-shop/issues");

    await open({}, "docs-site");
    expect(pageText()).toContain("This analysis found no issues.");
  });
});
