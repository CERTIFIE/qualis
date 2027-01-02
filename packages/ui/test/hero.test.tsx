// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DemoUi } from "./kit/demo-ui.ts";
import { theme } from "./kit/headers.ts";
import { location } from "./kit/navigation.ts";
import { card, linkOf, pageText, props, show, textOf, type Query } from "./kit/screen.tsx";

vi.mock("next/navigation", async () => (await import("./kit/navigation.ts")).navigation);
vi.mock("next/headers", async () => (await import("./kit/headers.ts")).headers);

let demo: DemoUi;
let pages: {
  home: typeof import("../app/page");
  projects: typeof import("../app/projects/page");
  solution: typeof import("../app/s/[solution]/page");
  overview: typeof import("../app/p/[project]/page");
  issues: typeof import("../app/p/[project]/issues/page");
  layout: typeof import("../components/hero/HeroFrame");
};

beforeAll(async () => {
  demo = await DemoUi.start();

  pages = {
    home: await import("../app/page"),
    projects: await import("../app/projects/page"),
    solution: await import("../app/s/[solution]/page"),
    overview: await import("../app/p/[project]/page"),
    issues: await import("../app/p/[project]/issues/page"),
    layout: await import("../components/hero/HeroFrame"),
  };
});

afterAll(() => demo.stop());

beforeEach(() => {
  theme.cookie = undefined;
});

afterEach(() => {
  location.pathname = "/";
  location.search = "";
});

const overview = async (query: Query = {}, project = "web-shop") =>
  show(await pages.overview.default(props({ project }, query)));
const issues = async (query: Query = {}) => show(await pages.issues.default(props({ project: "web-shop" }, query)));
const detail = () => screen.queryByRole("complementary", { name: "Issue details" });

describe("the start page", () => {
  it("lists the projects analysed last, with their gates", async () => {
    await show(await pages.home.default(props({})));

    expect(pageText()).toContain("What stops your code from passing, and what to fix first.");
    expect(linkOf(/^Web shop/)).toBe("/p/web-shop");
    expect(textOf(screen.getByRole("link", { name: /^Web shop/ }))).toContain("Failed");
    expect(linkOf("All projects")).toBe("/projects");
  });

  it("leads a search to the projects", async () => {
    await expect(async () => show(await pages.home.default(props({}, { q: "web shop" })))).rejects.toThrow(
      "REDIRECT /projects?q=web%20shop",
    );
  });
});

describe("the projects", () => {
  const open = async (query: Query = {}) => show(await pages.projects.default(props({}, query)));
  const rows = () => screen.getAllByRole("rowheader").map((cell) => within(cell).getByRole("link").textContent);

  it("are a table with their totals", async () => {
    await open();

    expect(rows()).toEqual(["Docs site", "Web shop", "Platform worker", "Platform API", "Dates"]);
    expect(pageText()).toMatch(/Failing quality gate2 ?of 5Web shop, Platform worker/);
    expect(textOf(screen.getByRole("row", { name: /Platform API/ }))).toContain("88.6%");
  });

  it("are found by their name and by the one of their solution", async () => {
    await open({ q: "platform" });

    expect(rows()).toEqual(["Platform worker", "Platform API"]);
    expect(pageText()).toContain("2 projects matching “platform”");
  });

  it("say when none matches", async () => {
    await open({ q: "nothing" });

    expect(pageText()).toContain("No project matches “nothing”.");
  });
});

describe("the overview", () => {
  it("starts from what makes the gate fail", async () => {
    await overview();
    const gate = textOf(card("To pass the quality gate"));

    expect(gate).toContain("2 conditions to meet");
    expect(gate).toMatch(/Security rating.*weak hash algorithms.*src\/api\/client\.ts:1/);
    expect(gate).toMatch(/Coverage.*src\/cart\/total\.ts3 lines not covered/);
    expect(textOf(card("Also to look at"))).toContain("2 issues on new code that do not stop the gate");
    expect(detail()).toBeNull();
  });

  it("opens an issue beside the list, with its lines and its rule", async () => {
    await overview();
    await overview(Object.fromEntries(new URLSearchParams(linkOf(/^eval runs any text/)?.split("?")[1])));

    const panel = detail();

    expect(textOf(panel)).toContain("eval runs any text it is given.");
    expect(textOf(panel)).toContain('eval("total")');
    expect(textOf(panel)).toContain("Why is this an issue?");
    expect(linkOf("Open file", panel ?? undefined)).toMatch(/^\/p\/web-shop\/file\?path=src%2Fcart%2Ftotal\.ts&issue=/);
    expect(linkOf("Close the details")).toBe("/p/web-shop");
  });

  it("has every measure of the other look, a part at a time", async () => {
    await overview({ tab: "conditions" });
    expect(textOf(card(/^Quality gate · /))).toContain("Technical debt");

    await overview({ tab: "measures" });

    for (const title of ["Coverage on new code", "Duplications", "Technical debt", "Issues on new code", "Ratings"]) {
      expect(card(title)).toBeDefined();
    }

    await overview({ tab: "history" });
    expect(textOf(card("Analysis"))).toContain("Report schema");
  });

  it("says that there is nothing to fix", async () => {
    await overview({}, "docs-site");

    expect(pageText()).toContain("Nothing to fix");
  });

  it("says when there is no new code", async () => {
    await overview({ scope: "new" }, "platform-worker");

    expect(pageText()).toContain("No new code to measure");
  });
});

describe("the issues", () => {
  it("open beside the list and keep its filters", async () => {
    await issues({ type: "security-hotspot" });
    const href = linkOf("eval runs any text it is given.") ?? "";

    expect(href).toMatch(/^\/p\/web-shop\/issues\?type=security-hotspot&issue=/);
    await issues(Object.fromEntries(new URLSearchParams(href.split("?")[1])));

    expect(textOf(detail())).toContain("eval runs any text it is given.");
    expect(linkOf("Close the details")).toBe("/p/web-shop/issues?type=security-hotspot");
  });

  it("keep the filters of the other look", async () => {
    await issues();

    expect(linkOf(/^Security hotspot/)).toBe("/p/web-shop/issues?type=security-hotspot");
    expect(textOf(screen.getAllByRole("group").find((group) => group.matches("details")))).toContain("Filters");
  });
});

describe("a solution", () => {
  it("has its projects in a table", async () => {
    await show(await pages.solution.default(props({ solution: "platform" })));

    expect(textOf(screen.getByRole("table"))).toMatch(/Platform worker.*Platform API/);
    expect(textOf(card("Quality gates"))).toContain("1 of 2 failing");
  });

  it("says that nothing was analysed yet", async () => {
    await show(await pages.solution.default(props({ solution: "empty-suite" })));

    expect(pageText()).toContain("run qualis analyze in the solution folder");
  });
});

describe("the frame", () => {
  const open = async (pathname: string, search = "") => {
    location.pathname = pathname;
    location.search = search;
    const { HeroFrame } = pages.layout;

    await show(<HeroFrame theme={{ look: "hero", mode: "auto", moves: true }}>the page</HeroFrame>);
  };

  it("leads to every page of the project, on the analysis chosen", async () => {
    await open("/p/web-shop/file", "?a=old");
    const rail = screen.getByRole("navigation", { name: "Main" });

    expect(linkOf("Issues", rail)).toBe("/p/web-shop/issues?a=old");
    expect(linkOf("Dependencies", rail)).toBe("/p/web-shop/dependencies?a=old");
    expect(within(rail).getByRole("link", { current: "page" }).textContent).toBe("Code");
    expect(linkOf("Platform", rail)).toBe("/s/platform");
  });

  it("has no page of a project elsewhere, and leaves out what was not analysed", async () => {
    await open("/projects");
    expect(linkOf("Issues")).toBeNull();

    await open("/p/platform-worker");
    expect(linkOf(/^Issues/)).toBe("/p/platform-worker/issues");
    expect(linkOf("Dependencies")).toBeNull();
  });

  it("leaves the whole window to the start page", async () => {
    await open("/");

    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.getByRole("button", { name: "Settings" })).toBeDefined();
  });
});
