// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { DemoUi } from "./kit/demo-ui.ts";
import { card, linkOf, pageText, props, show, textOf, type Query } from "./kit/screen.tsx";

vi.mock("next/navigation", async () => (await import("./kit/navigation.ts")).navigation);
vi.mock("next/headers", async () => (await import("./kit/headers.ts")).headers);

let demo: DemoUi;
let page: typeof import("../app/p/[project]/page");

beforeAll(async () => {
  demo = await DemoUi.start();
  page = await import("../app/p/[project]/page");
});

afterAll(() => demo.stop());

const open = async (project: string, query?: Query) => show(await page.default(props({ project }, query)));

describe("the header of a project", () => {
  it("says which analysis is shown, that it is behind its branch, and why the gate failed", async () => {
    await open("web-shop");

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Web shop");
    expect(pageText()).toContain("This analysis is 2 commits behind main · latest commit 21 h ago");
    expect(pageText()).toContain("2 of 9 conditions failed on Shop gate");

    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "30 Nov · main · latest",
      "24 Nov · main · history",
      "17 Nov · main · history",
      "10 Nov · main · history",
    ]);
  });

  it("links the pages of the project, with the analysis when it is not the latest", async () => {
    const a = "web-shop-2026-11-17T10:00:00.000Z";

    await open("web-shop", { a });

    const tabs = ["Issues", "Code", "Rules", "Dependencies"].map((name) => linkOf(new RegExp(`^${name}`)));

    expect(tabs).toEqual(
      ["issues", "code", "rules", "dependencies"].map((sub) => `/p/web-shop/${sub}?a=${encodeURIComponent(a)}`),
    );
  });

  it("says that the branch has moved, and names the solution of the project", async () => {
    await open("platform-api");

    expect(pageText()).toContain("main has moved: the analysed commit is no longer on it · latest commit 9 days ago");
    expect(linkOf("Platform")).toBe("/s/platform");
  });
});

describe("the overview of the new code", () => {
  it("is shown first when the analysis has a reference", async () => {
    await open("web-shop");

    expect(pageText()).toContain("48 lines changed since origin/main · merge base 0123456");
    expect(textOf(card("Ratings"))).toContain("1 vulnerability · 1 hotspot to review");
    expect(textOf(card("Coverage on new code"))).toContain("62.5%");
    expect(linkOf(/^Overall code/)).toBe("/p/web-shop?scope=overall");
  });

  it("lists the conditions of the gate, the failed ones first, and why one has no data", async () => {
    await open("web-shop");
    const gate = card(/^Quality gate · Shop gate/);

    expect(textOf(gate)).toContain("3 passed2 failed4 no data");
    expect(textOf(gate)).toMatch(/Security ratingNew codeworse than A.*Failed.*fails below 80\.0%62\.5%Failed/);
    expect(textOf(gate)).toContain("fails above 0 · no test reports");
    expect(textOf(gate)).toContain("fails above 3.0% · no new code in this analysis");
    expect(textOf(gate)).toContain("fails above 0 · not evaluated: a source did not answer");
  });

  it("is off, with the reason, when the analysis has none", async () => {
    await open("platform-api");
    expect(pageText()).toContain("No new code: this is the reference branch.");

    await open("platform-worker");
    expect(pageText()).toContain("No new-code reference: this analysis ran without one");
  });
});

describe("the overview of the whole code", () => {
  beforeAll(() => open("web-shop", { scope: "overall" }));

  it("warns about the security of the repository", () => {
    expect(pageText()).toContain("2 security warnings about this repository");
    expect(pageText()).toContain("The link leaves the repository: not followed.");
  });

  it("shows how the measures changed since the previous analysis", () => {
    expect(pageText()).toContain("▲ 9");
    expect(pageText()).toContain("▲ 2h 12min");

    expect(
      screen.getAllByRole("slider", { name: /^Issues: 4 analyses, from 39 on 10 Nov to 51 on 30 Nov/ }),
    ).toHaveLength(2);
  });

  it("rates reliability, security and maintainability, with links to the issues", () => {
    const ratings = card("Ratings");

    expect(textOf(ratings)).toContain("10 bugs · worst blocker");
    expect(textOf(ratings)).toContain("9 vulnerabilities · 5 hotspots to review");
    expect(textOf(ratings)).toContain("27 code smells · debt ratio 7.42%");
    expect(linkOf("10 bugs", ratings)).toBe("/p/web-shop/issues?type=bug");
  });

  it("tells line coverage from branch coverage, and the files no report names", () => {
    const coverage = card("Coverage");

    expect(textOf(coverage)).toContain("41 of 52 lines · 11 uncovered");
    expect(textOf(coverage)).toContain("1 of 4 conditions");
    expect(textOf(coverage)).toContain("1 file is not in any coverage report and counts as not covered");
  });

  it("shows duplications, debt and tests", () => {
    expect(textOf(card("Duplications"))).toContain("24 lines · 2 blocks · 2 files");
    expect(textOf(card("Remediation effort of the code smells"))).toContain("464 min over 303 lines of code");
    expect(textOf(card("Tests"))).toMatch(/3 failing.*92\.3%36 passed.*1 skipped/);
  });

  it("counts the issues by type and severity", () => {
    const issues = card("By severity");

    expect(textOf(issues)).toContain("51 issues · 13h 4min estimated effort");
    expect(textOf(issues)).toContain("Code smells2752.9%");
    expect(textOf(issues)).toContain("Blocker917.6%");
    expect(linkOf("Open issues", issues)).toBe("/p/web-shop/issues");
  });

  it("shows the functions by complexity and maintainability", () => {
    const size = card("Size and complexity");

    expect(textOf(size)).toContain("19 files · 12 functions · 3 classes");
    expect(textOf(size)).toContain("Very high >5018.3%");
  });

  it("lists the languages, the plugins and the messages of the analysis", () => {
    const info = card("Analysis");

    expect(textOf(info)).toContain("TypeScript 15 files23376.9%");
    expect(textOf(info)).toContain("24 lines of code · 1 file not in the measures above");
    expect(textOf(info)).toContain("10 messages");
    expect(textOf(info)).toContain("from security, dependencies, core");
  });
});

describe("what can be chosen on the overview", () => {
  const first = () => textOf(within(card("Hotspots")).getAllByRole("link", { name: /\.ts/ })[0]);

  it("ranks the functions to look at first by three measures", async () => {
    await open("web-shop", { scope: "overall" });
    expect(first()).toContain("legacyTotal");
    const choices = ["Cyclomatic", "Cognitive", "Lowest MI"].map((name) => linkOf(name));

    expect(new Set(choices).size).toBe(3);

    for (const href of choices) {
      const query = Object.fromEntries(new URL(href ?? "", "http://localhost").searchParams);

      await open("web-shop", query);
      expect(first()).toContain("src/cart/legacy.ts");
    }

    expect(textOf(card("Hotspots"))).toMatch(/legacyTotalsrc\/cart\/legacy\.ts:462total/);
  });

  it("draws the history of four measures, failed gates marked", async () => {
    for (const [metric, label] of [
      ["issues", "Issues"],
      ["coverage", "Coverage"],
      ["debt", "Technical debt"],
      ["loc", "Lines of code"],
    ] as const) {
      await open("web-shop", { scope: "overall", hm: metric });
      const activity = card("Activity");

      expect(within(activity).getByRole("slider", { name: new RegExp(`^${label}:`) })).toBeTruthy();
      expect(within(activity).getAllByRole("row")).toHaveLength(4);
      expect(within(activity).getAllByTitle("Quality gate failed")).toHaveLength(2);
    }
  });
});

describe("an overview with missing data", () => {
  it("says why there is no coverage and no test, and what to do", async () => {
    await open("platform-worker");

    expect(textOf(card("Coverage"))).toContain(
      "No coverage report foundNo file matches coverage/*.xml.Check the pattern.",
    );

    expect(pageText()).toContain("Coverage—no coverage report");
    expect(textOf(card("Tests"))).toContain("The configuration names no test report.");
    expect(textOf(card("Tests"))).toContain("dotnet test --logger trx");
    expect(textOf(card("Duplications"))).toContain("Duplication detection is off");
  });

  it("says that nothing repeats when no block is duplicated", async () => {
    await open("docs-site", { scope: "overall" });

    expect(textOf(card("Duplications"))).toContain(
      "No block of at least 100 tokens and 10 lines repeats in the 1 source file",
    );

    expect(textOf(card("Coverage"))).toContain("no branch data");
  });

  it("waits for the second analysis to show a trend", async () => {
    await open("dates");

    expect(pageText()).toContain("Only one analysis so far: the next ones appear here.");
    expect(pageText()).not.toContain("commits behind");
  });
});

describe("a project without a valid analysis", () => {
  it("says how to make one, and which files could not be read", async () => {
    const { Workspace } = await import("../lib/workspace");
    const project = await Workspace.store().project("web-shop");

    if (!project) {
      throw new Error("The demo has no web-shop");
    }

    vi.spyOn(Workspace.store(), "project").mockResolvedValue({ ...project, analyses: [] });
    await open("web-shop");
    vi.restoreAllMocks();

    expect(pageText()).toContain("No analyses yet");
    expect(pageText()).toContain("npx qualis analyze");
    expect(pageText()).toMatch(/broken\.json — Not a valid Qualis report: Not valid JSON/);
  });

  it("is not found when there is no such project", async () => {
    await expect(open("nope")).rejects.toThrow("NOT FOUND");
  });
});
