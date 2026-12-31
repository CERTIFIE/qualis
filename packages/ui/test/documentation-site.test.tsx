// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import english from "@docs/dictionaries/en/interface.json";
import italian from "@docs/dictionaries/it/interface.json";
import type { DocsNav, DocsPage, DocsSearchEntry } from "@docs/types/docs-data.ts";
import { SitePage } from "@docs/website/components/SitePage/index.tsx";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { textOf } from "./kit/screen.tsx";

const page: DocsPage = {
  slug: "guides/usage",
  title: "Usage",
  description: "",
  group: "Guides",
  blocks: [{ type: "heading", depth: 2, id: "steps", children: [{ type: "text", text: "Steps" }] }],
  toc: [{ id: "steps", depth: 2, text: "Steps" }],
  wide: false,
  prev: null,
  next: null,
  markdown: "",
  source: "https://example.com/usage.md",
};

const nav: DocsNav = {
  version: "1.0.0",
  versionLabel: "1.0.0",
  groups: [{ title: "Guides", icon: "rocket", items: [{ slug: "guides/usage", title: "Usage" }] }],
  top: [
    { slug: "guides/usage", title: "Guides", groups: ["Guides"] },
    { slug: "rules/index", title: "Rules", groups: ["Rules"] },
  ],
  repositoryUrl: "https://example.com",
  siteUrl: "https://example.com/docs/",
  releaseUrl: "https://example.com/release",
  stableUrl: null,
};

const entry = (title: string, kind: DocsSearchEntry["kind"] = "page"): DocsSearchEntry => {
  return { kind, section: "Guides", title, slug: title.toLowerCase(), text: `About ${title}` };
};

const field = () => screen.queryByRole("textbox", { name: "Search pages and rules" });

beforeEach(() => {
  window.localStorage.clear();
  Reflect.set(window, "QUALIS_SEARCH", [entry("Coverage"), entry("Commands"), entry("Sql", "rule"), null]);

  // jsdom draws no dialogs.
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };

  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Reflect.deleteProperty(window, "QUALIS_SEARCH");
});

describe("a page of the documentation site", () => {
  it("links the pages next to it, wherever the site is", () => {
    render(<SitePage page={page} nav={nav} language="en" texts={english} />);

    expect(screen.getByRole("link", { name: "Rules" }).getAttribute("href")).toBe("../rules/index.html");
    expect(screen.getByRole("link", { name: "View source" }).getAttribute("href")).toBe(page.source);
    expect(textOf(screen.getByRole("navigation", { name: "On this page" }))).toContain("Steps");
  });

  it("links the repository when the page has no source, and has no index without sections", () => {
    render(<SitePage page={{ ...page, source: null, toc: [], wide: true }} nav={nav} language="en" texts={english} />);

    expect(screen.getByRole("link", { name: "Source code" }).getAttribute("href")).toBe(nav.repositoryUrl);
    expect(screen.queryByRole("navigation", { name: "On this page" })).toBeNull();
  });

  it("opens and closes the menu", async () => {
    render(<SitePage page={page} nav={nav} language="en" texts={english} />);
    const menu = screen.getByRole("button", { name: "Menu" });

    await userEvent.click(menu);
    expect(menu.getAttribute("aria-expanded")).toBe("true");
    await userEvent.click(menu);
    expect(menu.getAttribute("aria-expanded")).toBe("false");
  });

  it("changes the theme, and remembers it", async () => {
    render(<SitePage page={page} nav={nav} language="en" texts={english} />);
    const toggle = screen.getByRole("button", { name: "Toggle theme" });
    const isDark = () => document.documentElement.classList.contains("dark");
    const before = isDark();

    await userEvent.click(toggle);
    expect(isDark()).toBe(!before);
    expect(window.localStorage.getItem("qualis-theme")).toBe(before ? "light" : "dark");
  });
});

describe("the language of the documentation site", () => {
  it("has its texts, and links the same page in the others", async () => {
    render(<SitePage page={page} nav={nav} language="it" texts={italian} />);

    expect(screen.getByRole("link", { name: "Vedi il sorgente" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Rules" }).getAttribute("href")).toBe("../rules/index.html");

    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Lingua" }), "en");
    expect(window.localStorage.getItem("qualis-language")).toBe("en");
  });

  it("says that a page is in English, or that the English one has changed", () => {
    const { rerender } = render(
      <SitePage page={{ ...page, translation: "missing" }} nav={nav} language="it" texts={italian} />,
    );

    expect(screen.getByRole("note").textContent).toContain("non è ancora tradotta");
    expect(screen.queryByRole("link", { name: "Leggi la pagina in inglese" })).toBeNull();
    expect(screen.getByRole("heading", { level: 1 }).closest("[lang]")?.getAttribute("lang")).toBe("en");

    rerender(<SitePage page={{ ...page, translation: "outdated" }} nav={nav} language="it" texts={italian} />);

    expect(screen.getByRole("link", { name: "Leggi la pagina in inglese" }).getAttribute("href")).toBe(
      "../../guides/usage.html",
    );
  });
});

describe("the search of the documentation site", () => {
  it("opens with its button, ⌘K and /, and closes with a click outside", async () => {
    render(<SitePage page={page} nav={nav} language="en" texts={english} />);

    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(field()).not.toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Close the search" }));
    expect(field()).toBeNull();

    await userEvent.keyboard("/");
    expect(field()).not.toBeNull();
    await userEvent.keyboard("{Meta>}k{/Meta}");
    expect(field()).toBeNull();
  });

  it("lists the pages first, then what matches, and moves with the arrows", async () => {
    render(<SitePage page={page} nav={nav} language="en" texts={english} />);
    await userEvent.keyboard("/");
    const input = field() ?? document.body;
    const reached = () => screen.getAllByRole("listitem").map((item) => item.dataset.active === "true");

    expect(reached()).toEqual([true, false]);

    await userEvent.type(input, "{ArrowDown}");
    expect(reached()).toEqual([false, true]);
    await userEvent.type(input, "{ArrowDown}{ArrowUp}");
    expect(reached()).toEqual([false, true]);

    await userEvent.type(input, "sql");
    expect(screen.getByRole("link", { name: /Sql/ }).getAttribute("href")).toBe("../sql.html");

    await userEvent.type(input, "nothing{Enter}");
    expect(screen.getByText("No results for “sqlnothing”")).toBeTruthy();
  });

  it("finds nothing without an index", async () => {
    Reflect.deleteProperty(window, "QUALIS_SEARCH");
    render(<SitePage page={page} nav={nav} language="en" texts={english} />);
    await userEvent.keyboard("/");

    expect(screen.getByText("No results for “”")).toBeTruthy();
  });
});
