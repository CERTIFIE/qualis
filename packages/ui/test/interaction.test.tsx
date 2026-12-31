// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AreaTrend } from "../components/charts/TrendChart/components/AreaTrend";
import { CodeFrame } from "../app/p/[project]/file/components/SourceCard/components/CodeFrame";
import { ScrollToLine } from "../app/p/[project]/file/components/ScrollToLine";
import { DrawerToggle } from "../app/p/[project]/issues/components/DrawerToggle";
import { FavButton } from "../components/favorites/FavButton";
import { FavMark } from "../components/favorites/FavMark";
import { ProjectsBrowser } from "../components/favorites/ProjectsBrowser";
import { HeaderNav } from "../components/header/HeaderNav";
import { HeaderSearch } from "../components/header/HeaderSearch";
import { SiteHeader } from "../components/header/SiteHeader";
import { AnalysisSelect } from "../components/project/AnalysisSelect";
import { CopyButton } from "../components/shared/CopyButton";
import { ParamInput } from "../components/shared/ParamInput";
import { TrendSeries } from "../lib/trend-series";
import { location, router } from "./kit/navigation.ts";
import { StillObserver } from "./kit/resize-observer.ts";

const labelIndices = TrendSeries.labelled;

vi.mock("next/navigation", async () => (await import("./kit/navigation.ts")).navigation);
vi.mock("next/headers", async () => (await import("./kit/headers.ts")).headers);

beforeEach(() => {
  location.pathname = "/";
  location.search = "";
  window.localStorage.clear();
  vi.stubGlobal("ResizeObserver", StillObserver);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("the header", () => {
  it("floats once the page scrolls, and settles near the top", () => {
    vi.stubGlobal("requestAnimationFrame", (run: () => void) => {
      run();

      return 0;
    });

    render(<SiteHeader>Qualis</SiteHeader>);
    const scrollTo = (y: number) => {
      vi.stubGlobal("scrollY", y);
      fireEvent.scroll(window);

      return screen.getByRole("banner").dataset.floating;
    };

    expect([10, 30, 10, 5].map(scrollTo)).toEqual([undefined, "true", "true", undefined]);
  });

  it.each([
    ["/", ["Projects", "Docs"], "Projects"],
    ["/p/web%20shop/issues", ["Projects", "Rules", "Docs"], "Projects"],
    ["/p/web%20shop/rules/a", ["Projects", "Rules", "Docs"], "Rules"],
    ["/docs/security", ["Projects", "Docs"], "Docs"],
  ])("marks where you are on %s", (pathname, links, current) => {
    location.pathname = pathname;
    render(<HeaderNav />);

    expect(screen.getAllByRole("link").map((l) => l.textContent)).toEqual(links);
    expect(screen.getByRole("link", { current: "page" }).textContent).toBe(current);
  });
});

describe("the search of the header", () => {
  it.each([
    ["/", "Search projects", "/?q=a%20b"],
    ["/p/web-shop/issues", "Search files", "/p/web-shop/code?view=files&q=a%20b"],
  ])("on %s is: %s", async (pathname, label, url) => {
    location.pathname = pathname;
    render(<HeaderSearch />);
    await userEvent.type(screen.getByRole("searchbox", { name: label }), " a b {Enter}");

    expect(router.push).toHaveBeenCalledExactlyOnceWith(url);
  });

  it("takes the focus with ⌘K and /, but not with a / that is being typed", async () => {
    render(
      <>
        <HeaderSearch />
        <input aria-label="other" />
      </>,
    );

    const search = screen.getByRole("searchbox");
    const other = screen.getByRole("textbox", { name: "other" });

    await userEvent.keyboard("/");
    expect(document.activeElement).toBe(search);
    await userEvent.type(other, "/");
    expect(document.activeElement).toBe(other);
    await userEvent.keyboard("{Meta>}k{/Meta}");
    expect(document.activeElement).toBe(search);
  });

  it("suggests pages of the documentation, chosen with the arrows", async () => {
    const entry = (slug: string, title: string) => ({ slug, title, kind: "page", group: "Guide", text: title });

    location.pathname = "/docs";

    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(Response.json([entry("index", "Coverage start"), entry("coverage", "Coverage")])),
    );

    render(<HeaderSearch />);
    const search = screen.getByRole("combobox", { name: "Search docs" });

    await userEvent.type(search, "coverage");
    await vi.waitFor(() => expect(search.getAttribute("aria-expanded")).toBe("true"));
    expect(fetch).toHaveBeenCalledExactlyOnceWith("/api/docs/search");

    await userEvent.keyboard("{Enter}");
    await userEvent.type(search, "{ArrowDown}{Enter}");
    expect(router.push.mock.calls.flat()).toEqual(expect.arrayContaining(["/docs", "/docs/coverage"]));

    await userEvent.type(search, "{Escape}");
    expect(search.getAttribute("aria-expanded")).toBe("false");
  });

  it("finds nothing when the index cannot be read", async () => {
    location.pathname = "/docs";
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockRejectedValue(new Error("offline")));
    render(<HeaderSearch />);
    await userEvent.type(screen.getByRole("combobox"), "coverage{Enter}");

    expect(router.push).not.toHaveBeenCalled();
  });

  it("is cleared on the next page", async () => {
    const view = render(<HeaderSearch />);

    await userEvent.type(screen.getByRole("searchbox"), "abc");
    location.pathname = "/p/web-shop";
    view.rerender(<HeaderSearch />);

    expect(screen.getByRole<HTMLInputElement>("searchbox").value).toBe("");
  });
});

describe("a search kept in the URL", () => {
  it("changes the URL once, a moment after the last key, and starts from the first page", () => {
    vi.useFakeTimers();
    location.pathname = "/p/a/issues";
    location.search = "type=bug&n=80";
    render(<ParamInput name="q" placeholder="Search messages" reset={["n"]} />);
    const input = screen.getByRole("searchbox");

    fireEvent.change(input, { target: { value: "ev" } });
    vi.advanceTimersByTime(100);
    fireEvent.change(input, { target: { value: "eval" } });
    vi.advanceTimersByTime(199);
    expect(router.replace).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);

    expect(router.replace).toHaveBeenCalledExactlyOnceWith("/p/a/issues?type=bug&q=eval", { scroll: false });
  });

  it("follows the URL, and leaves it when emptied", () => {
    vi.useFakeTimers();
    location.search = "q=one";
    const view = render(<ParamInput name="q" placeholder="Search" />);
    const input = screen.getByRole<HTMLInputElement>("searchbox");

    location.search = "q=two";
    view.rerender(<ParamInput name="q" placeholder="Search" />);
    expect(input.value).toBe("two");

    fireEvent.change(input, { target: { value: "" } });
    vi.runAllTimers();
    expect(router.replace).toHaveBeenCalledWith("/", { scroll: false });
  });
});

describe("the choice of the analysis", () => {
  it("is in the URL, except the latest", async () => {
    location.pathname = "/p/a";
    location.search = "scope=overall&a=old";
    const options = [
      { id: "new", label: "Latest" },
      { id: "old", label: "Old" },
      { id: "older", label: "Older" },
    ];

    render(<AnalysisSelect options={options} current="old" />);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Analysis" }), "Older");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Analysis" }), "Latest");

    expect(router.push.mock.calls.flat()).toEqual(["/p/a?scope=overall&a=older", "/p/a?scope=overall"]);
  });
});

describe("the code", () => {
  it("shows or hides coverage, duplications and issues", async () => {
    render(
      <CodeFrame toolbar={{ issues: 3, duplications: 0 }} legend="Legend">
        <span>source</span>
      </CodeFrame>,
    );

    const code = screen.getByText("source").parentElement;

    expect(code?.dataset.hidden).toBe("");

    for (const name of [/^Coverage/, /^Duplications ?\(none\)/, /^Issues 3/]) {
      await userEvent.click(screen.getByRole("checkbox", { name }));
    }

    expect(code?.dataset.hidden).toBe("coverage duplications issues");
  });

  it("scrolls to the line it opens on, when there is one", () => {
    const scroll = vi.fn<(to: ScrollToOptions) => void>();

    vi.stubGlobal("scrollTo", scroll);
    render(<ScrollToLine line={3} />);
    expect(scroll).not.toHaveBeenCalled();

    render(
      <>
        <i id="L4" />
        <ScrollToLine line={4} />
      </>,
    );

    expect(scroll).toHaveBeenCalledExactlyOnceWith({ top: -window.innerHeight / 3 });
  });

  it("can be copied", async () => {
    vi.useFakeTimers();
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);

    vi.stubGlobal("navigator", { clipboard: { writeText } });
    render(<CopyButton text="qualis analyze" />);
    const button = screen.getByRole("button", { name: "Copy" });

    fireEvent.click(button);
    await act(() => Promise.resolve());
    expect(writeText).toHaveBeenCalledWith("qualis analyze");
    expect(button.textContent).toBe("Copied");

    act(() => {
      vi.runAllTimers();
    });

    expect(button.textContent).toBe("Copy");
  });
});

describe("the filters on a small screen", () => {
  it("open and close", async () => {
    render(
      <>
        <DrawerToggle count={2} />
        <aside id="facets" />
      </>,
    );

    const button = screen.getByRole("button", { name: "Filters2" });

    await userEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(document.querySelector("#facets")?.className).toBe("open");
    await userEvent.click(button);
    expect(document.querySelector("#facets")?.className).toBe("");
  });
});

describe("the favorites", () => {
  const browser = (
    <ProjectsBrowser
      solutions={[{ id: "suite", projects: ["inner"], latest: "2026-11-01" }]}
      projects={[
        { key: "inner", latest: "2026-11-01" },
        { key: "alone", latest: "2026-11-02" },
      ]}
      solutionCards={{ suite: <p>Suite card</p> }}
      projectCards={{ alone: <p>Alone card</p>, inner: <p>Never shown</p> }}
      flatCards={{ inner: <p>Inner card</p> }}
    />
  );

  it("are kept in this browser and marked everywhere", async () => {
    render(
      <>
        <FavButton kind="projects" id="inner" name="Inner" />
        <FavMark projectKey="inner" />
      </>,
    );

    expect(screen.queryByTitle("Favorite")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Add Inner to favorites" }));

    expect(screen.getByRole("button", { name: "Remove Inner from favorites" }).getAttribute("aria-pressed")).toBe(
      "true",
    );

    expect(screen.getByTitle("Favorite")).toBeTruthy();

    expect(JSON.parse(window.localStorage.getItem("qualis:favorites") ?? "")).toEqual({
      projects: ["inner"],
      solutions: [],
    });
  });

  it("can be shown alone, a project of a solution with a card of its own", async () => {
    window.localStorage.setItem("qualis:favorites", JSON.stringify({ projects: ["inner"], solutions: [] }));
    render(browser);
    expect(screen.getAllByText(/card$/).map((c) => c.textContent)).toEqual(["Alone card", "Suite card"]);

    await userEvent.click(screen.getByRole("button", { name: /^Favorites/ }));
    expect(screen.getByRole("heading").textContent).toBe("Favorites");
    expect(screen.getAllByText(/card$/).map((c) => c.textContent)).toEqual(["Inner card"]);
  });

  it("lead back to all projects when there are none", async () => {
    window.localStorage.setItem("qualis:favorites", "{}");
    window.localStorage.setItem("qualis:projects-view", "favorites");
    render(browser);
    expect(screen.getByText("No favorites yet")).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Show all projects" }));
    expect(screen.getByText("Suite card")).toBeTruthy();
  });

  it("follow another tab of the browser", () => {
    render(<FavMark projectKey="alone" />);
    window.localStorage.setItem("qualis:favorites", JSON.stringify({ projects: ["alone"] }));

    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "qualis:favorites" }));
    });

    expect(screen.getByTitle("Favorite")).toBeTruthy();
  });

  it("last until the page is reloaded when nothing can be stored", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });

    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });

    render(<FavButton kind="solutions" id="suite" name="Suite" inline />);
    await userEvent.click(screen.getByRole("button"));

    expect(screen.getByRole("button", { name: "Remove Suite from favorites" })).toBeTruthy();
    vi.restoreAllMocks();
  });
});

describe("a trend", () => {
  const points = [
    { date: "2026-11-10T10:00:00Z", value: 12 },
    { date: "2026-11-11T10:00:00Z", value: 9, failed: true },
    { date: "2026-11-12T10:00:00Z", value: 9 },
    { date: "2026-11-13T10:00:00Z", value: 15 },
  ];
  const readout = () => document.querySelector("[data-slot=trend-readout]")?.textContent;
  const tone = () => {
    const change = document.querySelector<HTMLElement>("[data-slot=trend-readout] [data-tone]");

    return change ? `dl ${change.dataset.tone}` : undefined;
  };

  it("reads each analysis with the keyboard, and what changed", () => {
    render(<AreaTrend points={points} format="int" label="Issues" better="lower" big />);
    const slider = screen.getByRole("slider", {
      name: "Issues: 4 analyses, from 12 on 10 Nov to 15 on 13 Nov. Arrow keys read each analysis.",
    });
    const at = (i: number) => {
      fireEvent.change(slider, { target: { value: String(i) } });

      return [readout(), tone()];
    };

    expect(readout()).toBeUndefined();
    fireEvent.focus(slider);
    expect([readout(), tone()]).toEqual(["1513 Nov 2026, 10:00 UTC▲ +6 vs previous", "dl bad"]);
    expect(at(2)).toEqual(["912 Nov 2026, 10:00 UTC±0 vs previous", "dl flat"]);
    expect(at(1)).toEqual(["911 Nov 2026, 10:00 UTC▼ −3 vs previous · gate failed", "dl good"]);
    expect(at(0)).toEqual(["1210 Nov 2026, 10:00 UTCfirst analysis shown", "dl flat"]);
    expect(slider.getAttribute("aria-valuetext")).toBe("10 Nov: 12");
    fireEvent.blur(slider);
    expect(readout()).toBeUndefined();
  });

  it("reads the analysis under the pointer", () => {
    render(<AreaTrend points={points} format="count" label="Analyses" />);
    const plot = document.querySelector<HTMLElement>("[data-slot=trend-plot]");
    const area = document.querySelector("[data-slot=trend]");

    if (!plot || !area) {
      throw new Error("No chart");
    }

    plot.getBoundingClientRect = () => new DOMRect(100, 0, 300, 40);
    fireEvent.pointerMove(area, { clientX: 210 });
    expect(readout()).toContain("9 analyses11 Nov 2026");
    fireEvent.pointerMove(area, { clientX: 900 });
    expect(readout()).toContain("15 analyses13 Nov 2026");
    fireEvent.pointerLeave(area);
    expect(readout()).toBeUndefined();
  });

  it("says so when there is one analysis, no change or nothing", () => {
    const show = (values: number[]) => {
      cleanup();

      render(
        <AreaTrend
          points={points.slice(0, values.length).map((p, i) => ({ ...p, value: values[i] ?? 0 }))}
          format="pct"
          label="Coverage"
        />,
      );

      return document.querySelector("[data-slot=trend-hint]")?.textContent;
    };

    expect(show([80])).toBe("Only one analysis so far: the next ones appear here.");
    expect(show([80, 80, 80])).toBe("No change in 3 analyses");
    expect(show([])).toBeUndefined();
    expect(document.querySelector("[data-slot=trend]")).toBeNull();
  });

  it("shows the latest thirty, and at most eight dates", () => {
    const many = Array.from({ length: 40 }, (_, i) => ({
      date: new Date(Date.UTC(2026, 9, 1 + i)).toISOString(),
      value: i,
    }));

    render(<AreaTrend points={many} format="debt" label="Debt" big />);
    expect(screen.getByRole("slider").getAttribute("max")).toBe("29");
    expect(document.querySelectorAll("[data-slot=trend-dates] span")).toHaveLength(8);
    expect(labelIndices(3, 8)).toEqual([0, 1, 2]);
  });
});
