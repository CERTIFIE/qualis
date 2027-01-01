// @vitest-environment jsdom
import { Languages } from "@qualis/i18n";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FilteredRows } from "../components/hero/ProjectTable/components/FilteredRows/index.tsx";
import { SolutionTabs } from "../components/projects/ProjectsResults/components/SolutionCard/components/SolutionTabs/index.tsx";
import { SettingsButton } from "../components/settings/SettingsButton.tsx";
import { SettingsDialog } from "../components/settings/SettingsDialog/index.tsx";
import type { ThemeChoice } from "../types/theme-choice.ts";
import { router } from "./kit/navigation.ts";
import { StillObserver } from "./kit/resize-observer.ts";
import { textOf } from "./kit/screen.tsx";

vi.mock("next/navigation", async () => (await import("./kit/navigation.ts")).navigation);

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", StillObserver);
  Element.prototype.scrollIntoView = vi.fn<() => void>();
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  document.cookie = "qualis-theme=; max-age=0; path=/";
  document.cookie = "qualis-language=; max-age=0; path=/";
});

describe("the settings", () => {
  const open = (theme: ThemeChoice) => {
    // jsdom has no modal dialogs.
    HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
      this.open = true;
    };

    render(
      <>
        <SettingsButton />
        <SettingsDialog {...theme} />
      </>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
  };
  const names = (group: string) =>
    within(screen.getByRole("group", { name: group }))
      .getAllByRole("button")
      .map((button) => button.getAttribute("aria-label") ?? button.textContent);

  it("offer the modes and the lines with hero", () => {
    open({ look: "hero", mode: "dark", moves: true });

    expect(names("Theme")).toEqual(["Hero", "Read"]);
    expect(names("Appearance")).toEqual(["Light", "Dark", "Like the system"]);
    expect(screen.getByRole("button", { name: "Dark" }).getAttribute("aria-pressed")).toBe("true");
    expect(names("Moving lines")).toEqual(["On", "Off"]);
  });

  it("offer only light with read", () => {
    open({ look: "read", mode: "dark", moves: true });

    expect(names("Appearance")).toEqual(["Light"]);
    expect(screen.queryByRole("group", { name: "Moving lines" })).toBeNull();
  });

  it("offer the languages, and keep the chosen one in this browser", () => {
    open({ look: "read", mode: "light", moves: false });

    const list = screen.getByRole<HTMLSelectElement>("combobox", { name: "Language" });

    expect([...list.options].map(({ text }) => text)).toEqual(Languages.ALL.map(({ name }) => name));
    expect(list.value).toBe("en");

    fireEvent.change(list, { target: { value: "it" } });
    expect(document.cookie).toBe("qualis-language=it");
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("keep a choice in this browser and show the page with it", () => {
    open({ look: "hero", mode: "auto", moves: true });

    fireEvent.click(screen.getByRole("button", { name: "Dark" }));
    expect(document.cookie).toBe("qualis-theme=hero.dark.moving");

    fireEvent.click(screen.getByRole("button", { name: "Off" }));
    expect(document.cookie).toBe("qualis-theme=hero.auto.still");

    fireEvent.click(screen.getByRole("button", { name: "Read" }));
    expect(document.cookie).toBe("qualis-theme=read.auto.moving");
    expect(router.refresh).toHaveBeenCalledTimes(3);
  });
});

describe("the tabs of a solution", () => {
  beforeEach(() => {
    render(
      <SolutionTabs
        label="Projects in Platform"
        tabs={[
          { id: "", name: "All", panel: "the whole solution" },
          { id: "api", name: "API", gate: "failed", panel: "only the API" },
          { id: "worker", name: "Worker", gate: "none", panel: "only the worker" },
        ]}
      />,
    );
  });

  const shown = () => textOf(screen.getByRole("tabpanel"));

  it("show the whole solution, then the project chosen", () => {
    expect(shown()).toBe("the whole solution");

    fireEvent.click(screen.getByRole("tab", { name: "API, quality gate failed" }));
    expect(shown()).toBe("only the API");
  });

  it("follow the keyboard, around both ends", () => {
    const press = (key: string) => fireEvent.keyDown(screen.getByRole("tab", { selected: true }), { key });

    press("ArrowLeft");
    expect(shown()).toBe("only the worker");
    press("ArrowRight");
    expect(shown()).toBe("the whole solution");
    press("End");
    expect(shown()).toBe("only the worker");
    press("Home");
    press("a");
    expect(shown()).toBe("the whole solution");
    expect(document.activeElement?.textContent).toBe("All");
  });
});

describe("the filter of the table of projects", () => {
  beforeEach(() => {
    const row = (name: string) => (
      <tr key={name}>
        <td>{name}</td>
      </tr>
    );

    render(
      <FilteredRows
        title="Projects"
        head={null}
        rows={[
          { key: "shop", solution: null, isFailing: true, row: row("Shop") },
          { key: "api", solution: "platform", isFailing: false, row: row("API") },
        ]}
      />,
    );
  });

  const cells = () => screen.queryAllByRole("cell").map((cell) => cell.textContent);

  it("shows the projects that fail", () => {
    expect(cells()).toEqual(["Shop", "API"]);

    fireEvent.click(screen.getByRole("button", { name: /^Failing/ }));
    expect(cells()).toEqual(["Shop"]);
  });

  it("shows the favorites, those of a favorite solution too", () => {
    fireEvent.click(screen.getByRole("button", { name: /^Favorites/ }));
    expect(screen.getByText("No favorites yet")).toBeDefined();
    cleanup();

    window.localStorage.setItem("qualis:favorites", JSON.stringify({ projects: [], solutions: ["platform"] }));

    render(
      <FilteredRows
        title="Projects"
        head={null}
        rows={[
          {
            key: "api",
            solution: "platform",
            isFailing: false,
            row: (
              <tr key="api">
                <td>API</td>
              </tr>
            ),
          },
        ]}
      />,
    );

    expect(cells()).toEqual(["API"]);
  });
});
