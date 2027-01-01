// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { DemoUi } from "./kit/demo-ui.ts";
import { linkOf, pageText, props, show, textOf } from "./kit/screen.tsx";

vi.mock("next/navigation", async () => (await import("./kit/navigation.ts")).navigation);
vi.mock("next/headers", async () => (await import("./kit/headers.ts")).headers);

let demo: DemoUi;

beforeAll(async () => {
  demo = await DemoUi.start({ edgeCases: true });
});

afterAll(() => demo.stop());

const home = async () => show(await (await import("../app/page")).default(props({}, {})));
const overview = async (project: string) =>
  show(await (await import("../app/p/[project]/page")).default(props({ project })));

describe("a project none of whose reports can be read", () => {
  it("has a card that says why it shows nothing", async () => {
    await home();
    const card = [...document.querySelectorAll("[data-slot=project-card]")].find((c) =>
      textOf(c).includes("broken-app"),
    );

    expect(textOf(card)).toContain("No readable analysis");
    expect(textOf(card)).toContain("2 files in");
    expect(textOf(card)).not.toContain("no report.json yet");
    expect(linkOf(/broken-app/)).toBe("/p/broken-app");
  });

  it("has a page that names the files and what is wrong with them", async () => {
    await overview("broken-app");

    expect(pageText()).toContain("there is no valid report.json in it yet");
    expect(pageText()).toContain("broken-app/.qualis/report.json — Not a valid Qualis report");
    expect(pageText()).toContain("20261101T100000000Z.json — Not a valid Qualis report");
  });
});

describe("the filters of the issues, with commas in the names", () => {
  const issues = async (query: Record<string, string>) =>
    show(await (await import("../app/p/[project]/issues/page")).default(props({ project: "commas" }, query)));
  const rows = () => [...document.querySelectorAll("[data-slot=issue]")];
  const queryOf = (href: string | null) => Object.fromEntries(new URL(href ?? "", "http://localhost").searchParams);
  const facet = (name: RegExp) => queryOf(linkOf(name, screen.getByRole("complementary", { name: "Filters" })));

  it("find the file and the folder they are chosen for", async () => {
    await issues({});
    const file = facet(/^one,two\.ts/);
    const dir = facet(/^src\/a,b/);

    await issues(file);
    expect(rows()).toHaveLength(1);
    expect(textOf(document.querySelector("[data-slot=issue-file]"))).toContain("one,two.ts");

    await issues(dir);
    expect(rows()).toHaveLength(1);
  });

  it("add up, and are taken away one by one", async () => {
    await issues({});
    await issues(facet(/^one,two\.ts/));
    const both = facet(/^plain\.ts/);

    await issues(both);
    expect(rows()).toHaveLength(2);
    expect(facet(/^plain\.ts/)).toEqual(await issues({}).then(() => facet(/^one,two\.ts/)));
  });

  it("read the links made before", async () => {
    await issues({ file: "src/a/plain.ts,src/one.ts" });
    expect(rows()).toHaveLength(2);
  });
});

describe("a file whose source is nowhere", () => {
  it("says what to do, naming only what exists", async () => {
    const { Workspace } = await import("../lib/workspace");
    const loaded = await Workspace.store().report("docs-site");

    if (!loaded) {
      throw new Error("the demo has no Docs site");
    }

    const report = vi
      .spyOn(Workspace.store(), "report")
      .mockResolvedValue({ ...loaded, project: { ...loaded.project, folder: "" } });
    const { default: FilePage } = await import("../app/p/[project]/file/page");

    await show(FilePage(props({ project: "docs-site" }, { path: "src/page.ts" })));
    report.mockRestore();

    expect(pageText()).toContain("Source not available");
    expect(pageText()).not.toContain("Project menu");
    expect(pageText()).toContain("Analyse it with --include-sources to see the code here.");
    expect(pageText()).toContain("Without the source, only the issues and the measures are shown.");
  });
});

describe("a file with issues that is not analysed code", () => {
  it("shows its issues, and never what it holds", async () => {
    const { Workspace } = await import("../lib/workspace");
    const loaded = await Workspace.store().report("commas");
    const [first] = loaded?.report.issues ?? [];

    if (!loaded || !first) {
      throw new Error("the demo has no issues");
    }

    const secret = { ...first, id: "secret", path: ".env", message: "A file that holds secrets" };
    const report = vi
      .spyOn(Workspace.store(), "report")
      .mockResolvedValue({ ...loaded, report: { ...loaded.report, issues: [secret] } });
    const read = vi.spyOn((await import("../lib/projects/source-reader")).SourceReader, "read");
    const { default: FilePage } = await import("../app/p/[project]/file/page");
    const open = (query: Record<string, string>) => FilePage(props({ project: "commas" }, query));

    await show(open({ path: ".env" }));
    expect(pageText()).toContain(".env is not part of the analysed code");
    expect(pageText()).toContain("A file that holds secrets");
    expect(pageText()).not.toContain("Lines of code");

    await show(open({ path: ".env", issue: "secret", from: "issues" }));
    expect(screen.getByRole("complementary", { name: "Issue details" })).toBeTruthy();
    expect(read).not.toHaveBeenCalled();

    await expect(open({ path: "other.env" })).rejects.toThrow("NOT FOUND");
    report.mockRestore();
    read.mockRestore();
  });
});

describe("the texts for screen readers", () => {
  it("round the percentages as the screen does", async () => {
    const { default: Overview } = await import("../app/p/[project]/page");
    const long = () => pageText().match(/\.\d{3,}%/g);

    await home();
    expect(long()).toBeNull();

    for (const scope of ["new", "overall"]) {
      await show(await Overview(props({ project: "web-shop" }, { scope })));
      expect(long()).toBeNull();
    }

    expect(pageText()).toContain("Duplicated lines 0.0%");

    await show(await Overview(props({ project: "platform-api" }, { scope: "overall" })));
    expect(long()).toBeNull();
    expect(pageText()).toContain("Coverage 88.6%");
  });
});

describe("the counts", () => {
  /** The texts of the page that say 1 of several things: "1 files". What is in a <b> is part of the text around it. */
  const wrong = () =>
    document.body.innerHTML
      .replaceAll("<!-- -->", "")
      .replaceAll(/<\/?b>/g, "")
      .split(/<[^<>]*>/)
      .flatMap((text) => text.match(/(?<![\d.,])\b1 [a-z]+(?: [a-z]+)?/g) ?? [])
      .filter((text) => text.split(" ").some((word) => /(?:[^si]s|classes)$/.test(word) && word !== "vs"));
  const screens: Record<string, (project: string) => Promise<void>> = {
    overview: async (project) =>
      show(await (await import("../app/p/[project]/page")).default(props({ project }, { scope: "overall" }))),
    issues: async (project) => show(await (await import("../app/p/[project]/issues/page")).default(props({ project }))),
    code: async (project) => show(await (await import("../app/p/[project]/code/page")).default(props({ project }))),
    rules: async (project) => show(await (await import("../app/p/[project]/rules/page")).default(props({ project }))),
    dependencies: async (project) =>
      show(await (await import("../app/p/[project]/dependencies/page")).default(props({ project }))),
  };

  it.each(Object.keys(screens))("agree with their noun on the screen %s", async (name) => {
    for (const project of ["platform-worker", "docs-site", "dates", "commas", "web-shop"]) {
      await screens[name]?.(project);
      expect([project, ...wrong()]).toEqual([project]);
    }
  });

  it("name the only bug or vulnerability, and count several together", async () => {
    const { default: Overview } = await import("../app/p/[project]/page");

    await show(await Overview(props({ project: "web-shop" }, { scope: "overall" })));
    expect(pageText()).toContain("19 bugs and vulnerabilities");
    await show(await Overview(props({ project: "web-shop" }, { scope: "new" })));
    expect(textOf(document.querySelector("[data-slot=tile]"))).toContain("1 vulnerability");
    await show(await Overview(props({ project: "platform-worker" }, { scope: "overall" })));
    expect(textOf(document.querySelector("[data-slot=tile]"))).toContain("1 bug");
  });

  it("agree with their noun on the page of a file and of a rule", async () => {
    const { default: FilePage } = await import("../app/p/[project]/file/page");
    const { default: RulePage } = await import("../app/p/[project]/rules/[rule]/page");

    await show(await FilePage(props({ project: "docs-site" }, { path: "src/page.ts" })));
    expect(wrong()).toEqual([]);
    expect(pageText()).toContain("1 function · 0 classes");

    await show(await RulePage(props({ project: "platform-worker", rule: "csharp%3Anull-dereference" })));
    expect(wrong()).toEqual([]);
    expect(pageText()).toContain("1 issue in this project");
  });
});
