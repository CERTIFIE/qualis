// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { DemoUi } from "./kit/demo-ui.ts";
import { card, linkOf, pageText, props, show, textOf } from "./kit/screen.tsx";

vi.mock("next/navigation", async () => (await import("./kit/navigation.ts")).navigation);
vi.mock("next/headers", async () => (await import("./kit/headers.ts")).headers);

let demo: DemoUi;
let page: typeof import("../app/s/[solution]/page");

beforeAll(async () => {
  demo = await DemoUi.start();
  page = await import("../app/s/[solution]/page");
});

afterAll(() => demo.stop());

const open = async (solution: string) => show(await page.default(props({ solution })));

describe("the page of a solution", () => {
  it("adds up its projects and says which one is the weakest", async () => {
    await open("platform");

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Platform");
    expect(pageText()).toContain("sum of 2 projects");
    expect(pageText()).toContain("0.31% debt ratio · weighted");
    expect(pageText()).toContain("lowest: Platform API");
    expect(pageText()).toContain("worst: Platform worker, Platform API");
    expect(pageText()).toContain("Lines of code by project: Platform API 160, Platform worker 48.");
  });

  it("says what it is made of, and what each project concerns", async () => {
    await open("platform");
    const names = (element: Element | null | undefined) =>
      [...(element?.querySelectorAll("[title]") ?? [])]
        .map(textOf)
        .filter((text) => /^(Front|Back|API|Data)/.test(text));

    expect(names(screen.getByRole("heading", { level: 1 }).parentElement)).toEqual(["Backend", "API", "Database"]);
    expect(names(card("platform-api · main · 34 analyses"))).toEqual(["Backend", "API"]);
    expect(names(card("platform-worker · main · 1 analysis"))).toEqual(["Backend", "Database"]);
  });

  it("counts the gates of the projects, the failed first", async () => {
    await open("platform");
    const gates = card("Quality gates");

    expect(textOf(gates)).toMatch(/1 of 2 failing.*Platform worker.*Failed.*Platform API.*Passed/);
    expect(linkOf(/^Platform worker/, gates)).toBe("/p/platform-worker");
  });

  it("has a card for each project, with its trend or what is missing", async () => {
    await open("platform");

    expect(textOf(card("platform-worker · main · 1 analysis"))).toContain("No coverage data");
    expect(textOf(card("platform-worker · main · 1 analysis"))).toContain("Up to date");
    expect(textOf(card("platform-api · main · 34 analyses"))).toContain("Issues · latest 30 analyses");
  });

  it("passes when every project passes", async () => {
    await open("libraries");

    expect(textOf(card("Quality gates"))).toContain("Passed");
    expect(pageText()).not.toContain("failing");
  });

  it("says that nothing was analysed yet", async () => {
    await open("empty-suite");

    expect(pageText()).toContain("run qualis analyze in the solution folder");
  });

  it("is named in the browser tab, and not found when no folder has it", async () => {
    expect(await page.generateMetadata(props({ solution: "platform" }))).toEqual({ title: "Platform" });
    expect(await page.generateMetadata(props({ solution: "nope" }))).toEqual({ title: "Solution" });
    await expect(open("nope")).rejects.toThrow("NOT FOUND");
  });
});
