// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DocsArticle } from "@docs/components/DocsArticle/index.tsx";
import { DocsBlocks } from "@docs/components/DocsArticle/components/DocsBlocks/index.tsx";
import { DocsSidebar } from "@docs/components/DocsSidebar.tsx";
import { DocsToc } from "@docs/components/DocsToc.tsx";
import type { DocBlock, DocInline } from "@docs/types/doc-tree.ts";
import type { DocsNav, DocsPage } from "@docs/types/docs-data.ts";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DocsAppHost } from "../components/DocsAppHost";
import { textOf } from "./kit/screen.tsx";

const SITE = "https://example.com/docs/";

const text = (value: string): DocInline => ({ type: "text", text: value });
const paragraph = (value: string): DocBlock => ({ type: "paragraph", children: [text(value)] });
const show = (node: ReactNode) => render(<DocsAppHost siteUrl={SITE}>{node}</DocsAppHost>);
const showBlocks = (...blocks: DocBlock[]) => show(<DocsBlocks blocks={blocks} />).container;

beforeEach(() => window.localStorage.clear());

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe("the blocks of a page", () => {
  it("link the headings, but not the title of the page", () => {
    showBlocks(
      { type: "heading", depth: 1, id: "title", children: [text("Title")] },
      { type: "heading", depth: 2, id: "steps", children: [text("Steps")] },
    );

    expect(within(screen.getByRole("heading", { level: 1 })).queryByRole("link")).toBeNull();
    expect(screen.getByRole("heading", { level: 2 }).id).toBe("steps");
    expect(screen.getByRole("link", { name: "Link to this section" }).getAttribute("href")).toBe("#steps");
  });

  it("write emphasis, code, line breaks and every kind of link", () => {
    const page = showBlocks({
      type: "paragraph",
      children: [
        { type: "strong", children: [text("bold")] },
        { type: "code", text: "qualis" },
        { type: "br" },
        { type: "link", target: { page: "usage", hash: "steps" }, children: [text("a page")] },
        { type: "link", target: { hash: "here" }, children: [text("a section")] },
        { type: "link", target: { url: "https://example.org/" }, children: [text("an address")] },
        { type: "link", target: { file: "schema.json" }, children: [text("a file")] },
      ],
    });
    const hrefs = screen.getAllByRole("link").map((link) => link.getAttribute("href"));

    expect(page.querySelector("strong")?.textContent).toBe("bold");
    expect(page.querySelector("code")?.textContent).toBe("qualis");
    expect(page.querySelectorAll("br")).toHaveLength(1);
    expect(hrefs).toEqual(["/docs/usage#steps", "#here", "https://example.org/", `${SITE}schema.json`]);
  });

  it("number a list from its start, and check the tasks", () => {
    const list = { type: "list", start: 1, loose: false, items: [[paragraph("one")], [paragraph("two")]] } as const;
    const items = list.items.map((item) => [...item]);
    const page = showBlocks(
      { ...list, items, ordered: true, start: 3, checks: [null, null] },
      { ...list, items, ordered: true, checks: [null, null] },
      { ...list, items, ordered: false, checks: [true, false] },
      { ...list, items: [[paragraph("loose"), { type: "rule" }]], ordered: false, loose: true, checks: [null] },
    );
    const [third, first] = page.querySelectorAll("ol");

    expect(third?.getAttribute("start")).toBe("3");
    expect(first?.hasAttribute("start")).toBe(false);
    expect(screen.getAllByRole<HTMLInputElement>("checkbox").map((box) => box.checked)).toEqual([true, false]);
    expect([...page.querySelectorAll("li p")].map(textOf)).toEqual(["loose"]);
    expect(page.querySelectorAll("li hr")).toHaveLength(1);
  });

  it("show tables, notes, quotes, features and badges", () => {
    const page = showBlocks(
      { type: "table", header: [[text("Option")]], rows: [[[text("--strict")]]] },
      { type: "callout", kind: "warning", children: [paragraph("Careful")] },
      { type: "quote", children: [paragraph("Said")] },
      { type: "features", items: [{ title: "Fast", text: "Very" }] },
      {
        type: "badges",
        items: [
          { text: "Bug", tone: "accent" },
          { text: "CWE-1", tone: "plain" },
        ],
      },
    );

    expect(screen.getByRole("columnheader").textContent).toBe("Option");
    expect(screen.getByRole("cell").textContent).toBe("--strict");
    expect(screen.getByText("Careful")).toBeTruthy();
    expect(textOf(page.querySelector("blockquote"))).toBe("Said");
    expect(screen.getByText("Fast").nextElementSibling?.textContent).toBe("Very");
    expect(screen.getByText("Bug").dataset.tone).toBe("accent");
    expect(screen.getByText("CWE-1").dataset.tone).toBeUndefined();
  });

  it("need a host", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect(() => render(<DocsBlocks blocks={[paragraph("alone")]} />)).toThrow("inside a DocsHostContext");
  });
});

describe("a block of code", () => {
  const install: DocBlock = {
    type: "code",
    title: "",
    panels: [
      { label: "npm", code: "npm install" },
      { label: "pnpm", code: "pnpm add" },
    ],
  };
  const selected = () => screen.getAllByRole("tab", { selected: true }).map((tab) => tab.textContent);

  it("shows the tab chosen in any block, and remembers it", async () => {
    showBlocks(install, install);
    expect(selected()).toEqual(["npm", "npm"]);

    await userEvent.click(screen.getAllByRole("tab", { name: "pnpm" })[0] ?? document.body);
    expect(selected()).toEqual(["pnpm", "pnpm"]);
    expect(screen.getAllByText("npm install").every((code) => code.closest("pre")?.hidden)).toBe(true);

    cleanup();
    showBlocks(install);
    expect(selected()).toEqual(["pnpm"]);
  });

  it("ignores a remembered tab that it does not have, and storage that is not available", async () => {
    window.localStorage.setItem("qualis-tab", "yarn");
    showBlocks(install);
    expect(selected()).toEqual(["npm"]);

    const denied = () => {
      throw new Error("denied");
    };

    vi.spyOn(Storage.prototype, "getItem").mockImplementation(denied);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(denied);
    cleanup();
    showBlocks(install);
    await userEvent.click(screen.getByRole("tab", { name: "pnpm" }));
    expect(selected()).toEqual(["pnpm"]);
  });

  it("copies the text shown", async () => {
    const user = userEvent.setup();

    showBlocks(install);
    await user.click(screen.getByRole("tab", { name: "pnpm" }));
    await user.click(screen.getByRole("button", { name: "Copy code" }));

    await waitFor(() => expect(screen.getByRole("button", { name: "Copy code" }).textContent).toBe("Copied"));
    expect(await navigator.clipboard.readText()).toBe("pnpm add");
  });

  it("tones the examples of a rule", () => {
    showBlocks(
      ...["Noncompliant", "Compliant", "index.ts"].map((title): DocBlock => {
        return { type: "code", title, panels: [{ label: title, code: `${title} code` }] };
      }),
    );

    expect(screen.queryAllByRole("tab")).toEqual([]);
    expect(screen.getByText("Noncompliant").dataset.tone).toBe("danger");
    expect(screen.getByText("Compliant").dataset.tone).toBe("success");
    expect(screen.getByText("index.ts").dataset.tone).toBeUndefined();
  });
});

describe("the catalog of the rules", () => {
  const rule = (id: string, plugin: string, type: string, severity: string) => ({
    id: `${plugin}:${id}`,
    name: `Rule ${id}`,
    page: `rules/${plugin}/${id}`,
    plugin,
    type,
    typeLabel: type,
    severity,
    search: `${plugin}:${id} rule ${id}`,
  });
  const option = (value: string) => ({ value, label: value });
  const catalog: DocBlock = {
    type: "catalog",
    rules: [
      rule("sql", "typescript", "vulnerability", "critical"),
      rule("empty", "typescript", "bug", "major"),
      rule("sql", "csharp", "code-smell", "major"),
    ],
    plugins: ["typescript", "csharp"].map(option),
    types: ["vulnerability", "bug", "code-smell"].map(option),
    severities: ["critical", "major"].map(option),
  };
  const shown = () => screen.getAllByRole("link").map((link) => link.getAttribute("href"));

  it("filters by text, language, type and severity", async () => {
    showBlocks(catalog);
    expect(screen.getByText("3 of 3 rules")).toBeTruthy();
    expect(screen.getAllByText("vulnerability").at(-1)?.dataset.tone).toBe("danger");

    await userEvent.type(screen.getByRole("textbox", { name: "Search" }), "SQL rule");
    expect(shown()).toEqual(["/docs/rules/typescript/sql", "/docs/rules/csharp/sql"]);

    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Language" }), "typescript");
    expect(shown()).toEqual(["/docs/rules/typescript/sql"]);

    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Severity" }), "major");
    expect(screen.getByText("0 of 3 rules")).toBeTruthy();
  });

  it("opens with the filters of the address", () => {
    window.history.replaceState(null, "", "/docs/rules?type=bug&plugin=");
    showBlocks(catalog);

    expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "Type" }).value).toBe("bug");
    expect(shown()).toEqual(["/docs/rules/typescript/empty"]);
  });
});

describe("around a page", () => {
  const page: DocsPage = {
    slug: "usage",
    title: "Usage",
    description: "How to use it",
    group: "Guides",
    blocks: [paragraph("Text")],
    toc: [],
    wide: false,
    prev: { slug: "index", title: "Start" },
    next: { slug: "cli", title: "Command" },
    markdown: "# Usage",
    source: null,
  };
  const nav: DocsNav = {
    version: "1.0.0",
    versionLabel: "1.0.0",
    groups: [
      { title: "Start", icon: "rocket", items: [{ slug: "index", title: "Introduction" }] },
      { title: "Rules", icon: "other", items: [{ slug: "rules/typescript", title: "TypeScript" }] },
    ],
    top: [],
    repositoryUrl: "https://example.com",
    siteUrl: SITE,
    releaseUrl: "https://example.com/release",
    stableUrl: "https://example.com/stable",
  };

  it("the article links its neighbours and copies its Markdown", async () => {
    const user = userEvent.setup();

    show(<DocsArticle page={page} copyMarkdown />);
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/docs", "/docs/cli"]);

    await user.click(screen.getByRole("button", { name: "Copy MD" }));
    expect(await screen.findByRole("button", { name: "Copied" })).toBeTruthy();
    expect(await navigator.clipboard.readText()).toBe("# Usage");
  });

  it("the article has no button without Markdown, and no links at the ends", () => {
    show(<DocsArticle page={{ ...page, markdown: "", description: "", prev: null, next: null }} copyMarkdown />);

    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByText("How to use it")).toBeNull();
  });

  it("the navigation marks the page above a rule, and a new page closes the menu", async () => {
    const at = (current: string) => (
      <DocsAppHost siteUrl={SITE}>
        <DocsSidebar nav={nav} current={current} version="1.0.0" />
      </DocsAppHost>
    );
    const { rerender } = render(at("rules/typescript/sql"));
    const menu = screen.getByRole("button", { name: "Documentation menu" });

    expect(screen.getByRole("link", { current: "page" }).textContent).toBe("TypeScript");
    expect(screen.getByRole("link", { name: "Stable documentation" }).getAttribute("href")).toBe(nav.stableUrl);

    await userEvent.click(menu);
    expect(menu.getAttribute("aria-expanded")).toBe("true");

    rerender(at("index"));
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByRole("link", { current: "page" }).textContent).toBe("Introduction");
  });

  it('"On this page" follows the section in view', () => {
    const tops: Record<string, number> = { one: 0, two: 2000 };

    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return new DOMRect(0, tops[this.id] ?? 0, 0, 0);
    });

    show(
      <>
        <h2 id="one">One</h2>
        <h3 id="two">Two</h3>
        <DocsToc
          toc={[
            { id: "one", depth: 2, text: "One" },
            { id: "two", depth: 3, text: "Two" },
          ]}
        />
      </>,
    );

    const active = () => screen.getAllByRole("link").filter((link) => link.dataset.active);

    expect(active().map(textOf)).toEqual(["One"]);

    tops.two = 10;
    window.dispatchEvent(new Event("scroll"));

    return waitFor(() => expect(active().map(textOf)).toEqual(["Two"]));
  });
});
