// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { DemoUi } from "./kit/demo-ui.ts";
import { linkOf, pageText, props, show, textOf, type Query } from "./kit/screen.tsx";

vi.mock("next/navigation", async () => (await import("./kit/navigation.ts")).navigation);
vi.mock("next/headers", async () => (await import("./kit/headers.ts")).headers);

let demo: DemoUi;
let page: typeof import("../app/p/[project]/file/page");

beforeAll(async () => {
  demo = await DemoUi.start();
  page = await import("../app/p/[project]/file/page");
});

afterAll(() => demo.stop());

const open = async (path: string, query: Query = {}) =>
  show(await page.default(props({ project: "web-shop" }, { path, ...query })));

const lines = () => screen.queryAllByRole("row", { hidden: true }).filter(({ id }) => id.startsWith("L"));

const line = (n: number) => {
  const row = lines().find(({ id }) => id === `L${n}`);

  if (!row) {
    throw new Error(`No line ${n}`);
  }

  return row;
};

/** What is marked on a line. */
const marks = (n: number) => {
  const { coverage, ...others } = line(n).dataset;
  const names: Record<string, string> = { duplicated: "dup", target: "hl", marked: "issue-line" };

  return [...(coverage ? [`c-${coverage}`] : []), ...Object.keys(others).map((name) => names[name] ?? name)];
};

/** The query of a link, to open the page it leads to. */
const queryOf = (href: string | null) => Object.fromEntries(new URL(href ?? "", "http://localhost").searchParams);

const TOTAL = "src/cart/total.ts";

describe("the source of a file", () => {
  beforeAll(() => open(TOTAL));

  it("is read from the project folder, unchanged since the analysis", () => {
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Web shop");
    expect(pageText()).toContain(`Read from ${demo.root}/web-shop/${TOTAL} · unchanged since the analysis`);
    expect(lines()).toHaveLength(27);
    expect(textOf(line(5))).toBe("5 let sum = 0;");
  });

  it("marks coverage, duplications and new code on the lines", () => {
    expect(marks(5).sort()).toEqual(["c-ok", "dup", "new"]);
    expect(marks(12).sort()).toEqual(["c-no", "dup", "new"]);
    expect(marks(11)).toContain("c-part");
    expect(within(line(11)).getByTitle("Partially covered: 1 of 4 conditions")).toBeTruthy();
    expect(within(line(12)).getByTitle("Not covered")).toBeTruthy();
    expect(within(line(5)).getByTitle("Covered")).toBeTruthy();
    expect(marks(2)).toEqual([]);
  });

  it("underlines the text of an issue, also over more lines", () => {
    const marked = (n: number) => [...line(n).querySelectorAll("[data-mark]")].map((e) => e.textContent).join("");

    expect(marked(4)).toBe("total");
    expect(marked(18)).toBe('eval1eval("total")');

    expect([7, 8, 9].map(marked)).toEqual([
      "for (const item of items) {",
      "    sum += item.price * item.quantity;",
      "  }",
    ]);
  });

  it("explains each issue under its last line", () => {
    expect(textOf(line(9).nextElementSibling)).toContain("Remove value7: rule no empty.");
    expect(textOf(line(18).nextElementSibling)).toContain("Remove value18: rule no unused.");
    expect(textOf(line(18).nextElementSibling?.nextElementSibling)).toContain("eval runs any text it is given.");
  });

  it("comes with the measures, the functions and the duplicated blocks of the file", () => {
    expect(pageText()).toContain("2 functions · 0 classes");
    expect(pageText()).toMatch(/Lines 5–16 · 88 tokens, also in: ?src\/cart\/legacy\.ts:5–16/);
    expect(linkOf(/^src\/cart\/legacy\.ts/)).toContain("path=src%2Fcart%2Flegacy.ts");
  });
});

describe("an issue of a file", () => {
  it("opens beside the code, with its rule and the way to the next one", async () => {
    await open(TOTAL);
    await open(TOTAL, queryOf(linkOf("Go to the first issue (line 4)")));

    const panel = screen.getByRole("complementary");

    expect(textOf(panel)).toContain("Remove value4: functions should not be too complex.");
    expect(textOf(panel)).toContain("1 of 4 in file");
    expect(textOf(panel)).toContain("It also hides mistakes.");

    expect(linkOf("Functions should not be too complex", panel)).toBe(
      "/p/web-shop/rules/typescript%3Acognitive-complexity",
    );

    expect(marks(4)).toContain("hl");

    await open(TOTAL, queryOf(linkOf(/next/i, panel)));
    expect(textOf(screen.getByRole("complementary"))).toContain("2 of 4 in file");
  });

  it("leads back to the issues when it was opened from there", async () => {
    await open(TOTAL, { from: "issues" });
    expect(linkOf(/^Back to/)).toMatch(/^\/p\/web-shop\/issues/);
    await open(TOTAL);
    expect(linkOf(/^Back to/)).toMatch(/^\/p\/web-shop\/code/);
  });
});

describe("a line of a file", () => {
  it("is highlighted", async () => {
    await open(TOTAL, { line: "18" });

    expect(document.querySelectorAll("tr[data-target]")).toHaveLength(1);
    expect(marks(18)).toContain("hl");
  });
});

describe("a source that is not what was analysed", () => {
  it("is shown with a warning when the file changed", async () => {
    await open("src/cart/legacy.ts");

    expect(pageText()).toContain("This file changed since the analysis.");
    expect(textOf(line(1))).toContain("// changed after the analysis");
  });

  it("is shown as it is when the report has no hash to compare", async () => {
    await open("src/api/client.ts");

    expect(pageText()).not.toContain("unchanged since the analysis");
    expect(textOf(line(1))).toContain("export const get");
  });

  it("comes from the report when it embeds the source", async () => {
    await open("src/api/session.ts");

    expect(pageText()).toContain("Source embedded in the report");

    expect(pageText()).toContain(
      "No coverage report mentions this file, so its 2 executable lines count as not covered",
    );

    expect(textOf(line(1))).toContain("hunter2");
  });

  it.each([
    ["src/removed.ts", "is not in the project folder any more"],
    ["src/assets/logo.ts", "is not a text file"],
    ["src/assets/big.ts", "is larger than 2 MB"],
  ])("is replaced by the list of the issues when it cannot be shown: %s", async (path, why) => {
    await open(path);

    expect(pageText()).toContain("Source not available");
    expect(pageText()).toContain(why);
    expect(lines()).toHaveLength(0);
  });

  it("still lists issues and coverage by line", async () => {
    await open("src/removed.ts");

    expect(pageText()).toContain("Line 3–5, col 1");
    expect(pageText()).toContain("2 covered · 1 not covered · 0 partially covered lines.");
  });
});

describe("a path that is not a source file", () => {
  it("leads to the dependencies when it is a lockfile, and is not found otherwise", async () => {
    await expect(open("pnpm-lock.yaml")).rejects.toThrow(/^REDIRECT \/p\/web-shop\/dependencies\?path=pnpm-lock\.yaml/);
    await expect(open("nope.ts")).rejects.toThrow("NOT FOUND");
  });

  it("names the browser tab", async () => {
    expect(await page.generateMetadata(props({ project: "web-shop" }, { path: TOTAL }))).toEqual({ title: "total.ts" });
    expect(await page.generateMetadata(props({ project: "web-shop" }))).toEqual({ title: "File" });
  });
});
