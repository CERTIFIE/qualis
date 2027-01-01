// @vitest-environment jsdom
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { screen } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { DemoUi } from "./kit/demo-ui.ts";
import { location } from "./kit/navigation.ts";
import { card, linkOf, pageText, props, show, textOf, type Query } from "./kit/screen.tsx";

vi.mock("next/navigation", async () => (await import("./kit/navigation.ts")).navigation);
vi.mock("next/headers", async () => (await import("./kit/headers.ts")).headers);

let demo: DemoUi;

beforeAll(async () => {
  demo = await DemoUi.start();
});

afterAll(() => demo.stop());

const rows = () => screen.queryAllByRole("row").slice(1).map(textOf);

describe("the page of the projects", () => {
  const open = async (query?: Query) => {
    const { default: Page } = await import("../app/page");

    await show(await Page(props({}, query)));
  };

  it("counts projects, solutions, failed gates and analyses", async () => {
    await open();

    expect(pageText()).toContain("Projects53 solutions");
    expect(pageText()).toContain("Failing quality gate2Web shop, Platform worker");
    expect(pageText()).toContain("2 problems");
    expect(document.querySelectorAll("[data-slot=projects] > div")).toHaveLength(5);
  });

  it("shows for each card the gate, how old the analysis is and where the project is", async () => {
    await open();

    expect(pageText()).toContain("1 of 2 failing");
    expect(pageText()).toContain("2 commits behind");
    expect(pageText()).toContain("1 of 2 behind");
    expect(pageText()).toContain("Never analysed");
    expect(pageText()).toContain(`${demo.root}/web-shop`);
  });

  it("finds projects by name, and says when it finds none", async () => {
    await open({ q: "shop" });
    expect(document.querySelectorAll("[data-slot=projects] > div")).toHaveLength(1);
    expect(pageText()).toContain("Web shop");
    expect(textOf(document.querySelector("[data-slot=projects]"))).not.toContain("Docs site");

    await open({ q: "zzz" });
    expect(document.querySelectorAll("[data-slot=projects] > div")).toHaveLength(0);
    expect(pageText()).toContain("zzz");
  });
});

describe("the page of the code", () => {
  const open = async (query?: Query, project = "web-shop") => {
    const { default: Page } = await import("../app/p/[project]/code/page");

    await show(await Page(props({ project }, query)));
  };

  it("shows the folders first, with the sums of their files", async () => {
    await open();

    expect(rows()).toHaveLength(5);
    expect(rows()[2]).toMatch(/^src15 files233120240677\.2%2450/);
    expect(rows()[4]).toContain("index.ts");
    expect(pageText()).toContain("1 file not in any report");
  });

  it("goes into a folder and back", async () => {
    await open({ dir: "src/cart" });

    expect(rows()).toHaveLength(2);
    expect(linkOf(/total\.ts/)).toBe("/p/web-shop/file?path=src%2Fcart%2Ftotal.ts");
    expect(linkOf("src")).toBe("/p/web-shop/code?dir=src");
  });

  it("lists all files, sorted by a measure in either direction", async () => {
    await open({ view: "files", sort: "coverage" });
    const down = rows();

    await open({ view: "files", sort: "coverage", flip: "1" });
    const up = rows();

    expect(down).toHaveLength(19);
    expect(new Set(up)).toEqual(new Set(down));
    expect(up[0]).not.toBe(down[0]);
  });

  it("finds files by path, and says when it finds none", async () => {
    await open({ view: "files", q: "PAGE" });
    expect(rows()).toHaveLength(7);

    await open({ view: "files", q: "zzzz" });
    expect(rows().join()).not.toContain(".ts");
  });
});

describe("the page of the dependencies", () => {
  const open = async (project: string, query?: Query) => {
    const { default: Page } = await import("../app/p/[project]/dependencies/page");

    await show(await Page(props({ project }, query)));
  };

  it("says which sources answered, and how well", async () => {
    await open("web-shop");

    expect(pageText()).toContain("123 packages checked100 from cache");
    expect(pageText()).toContain("60 of 123 packages checkedcached answers from 2026-11-20");
    expect(pageText()).toContain("NIST NVDnot reachable");
  });

  it("lists the vulnerable packages with their fix, or what was accepted", async () => {
    await open("web-shop");

    expect(rows()).toHaveLength(3);
    expect(rows()[0]).toMatch(/left-pad.*1\.0\.0.*direct.*CVE-2026-0001.*High.*7\.5.*1\.3\.0/);
    expect(rows()[1]).toMatch(/evil.*transitive.*dev.*Malicious.*no fix/);
    expect(rows()[2]).toContain("Accepted: Not reachable from the shop. (until 2027-01-31)");
  });

  it("narrows to a manifest", async () => {
    await open("web-shop", { path: "server/Server.csproj" });

    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toContain("Old.Json");
  });

  it("says when there is nothing to check, and when nothing was checked", async () => {
    await open("docs-site");
    expect(rows()).toHaveLength(0);
    expect(card("Advisory sources")).toBeTruthy();

    await open("dates");
    expect(rows()).toHaveLength(0);
    expect(screen.queryByText("Advisory sources")).toBeNull();
  });
});

describe("the page of the environment variables", () => {
  const open = async (project: string, query?: Query) => {
    const { default: Page, generateMetadata } = await import("../app/p/[project]/environment/page");

    await show(await Page(props({ project }, query)));
    expect(await generateMetadata(props({ project }, query))).toEqual({ title: `Environment · ${project}` });
  };

  it("lists the variables to set before a deploy, without a default first", async () => {
    await open("web-shop");

    expect(pageText()).toContain("2 environment variables · 1 added by the new code");
    expect(pageText()).toContain("Make sure that they all have a value in the environment you deploy to.");
    expect(rows()).toHaveLength(2);
    expect(rows()[0]).toBe("SHOP_DATABASE_URLNewnonesrc/cart/total.ts:7.env.example:1");
    expect(rows()[1]).toBe("PORTin the codeindex.ts:3");
  });

  it("links the files that have a page, and the reads without a name", async () => {
    await open("web-shop");

    expect(linkOf("src/cart/total.ts:7")).toBe("/p/web-shop/file?path=src%2Fcart%2Ftotal.ts&line=7");
    expect(screen.queryByRole("link", { name: ".env.example:1" })).toBeNull();
    expect(textOf(card("Read without writing their name"))).toContain("index.ts:9");
  });

  it("says when there is none, and when an older version did not look for them", async () => {
    await open("docs-site");
    expect(pageText()).toContain("No environment variables");

    await open("dates");
    expect(pageText()).toContain("Environment variables not searched");
  });
});

describe("the documentation in the app", () => {
  it("says how to build it, then shows its pages", async () => {
    const folder = await mkdtemp(path.join(tmpdir(), "qualis-docs-"));

    vi.stubEnv("QUALIS_DOCS_DIR", folder);
    location.pathname = "/docs";

    try {
      const { default: Layout } = await import("../app/docs/layout");
      const { default: Page, generateMetadata } = await import("../app/docs/[[...slug]]/page");
      const at = (...slug: string[]) => ({ params: Promise.resolve({ slug }) });

      await show(await Layout({ children: "the page" }));
      expect(pageText()).toContain("The documentation is not built");
      expect(pageText()).not.toContain("the page");

      await mkdir(path.join(folder, "pages"));
      const page = { slug: "one", title: "Page one", description: "About one.", toc: [], blocks: [] };

      await writeFile(path.join(folder, "pages/one.json"), JSON.stringify(page));
      expect(await generateMetadata(at("one"))).toEqual({ title: "Page one", description: "About one." });
      expect(await generateMetadata(at("two"))).toEqual({ title: "Documentation" });
      await expect(Page(at("two"))).rejects.toThrow("NOT FOUND");
    } finally {
      location.pathname = "/";
      await rm(folder, { recursive: true, force: true });
    }
  });
});

describe("a page that does not exist", () => {
  it("leads back to the projects, or to the documentation", async () => {
    const { default: NotFound } = await import("../app/not-found");
    const { default: DocsNotFound } = await import("../app/docs/not-found");

    await show(<NotFound />);
    expect(pageText()).toContain("Not found");
    expect(linkOf(/projects/i)).toBe("/");

    await show(<DocsNotFound />);
    expect(linkOf(/./)).toMatch(/^\/docs/);
  });
});
