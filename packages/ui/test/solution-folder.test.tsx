// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SolutionTabs } from "../components/projects/ProjectsResults/components/SolutionCard/components/SolutionTabs/index.tsx";
import { SheetNames } from "../components/projects/ProjectsResults/components/SolutionCard/components/SolutionTabs/lib/sheet-names.ts";
import { Screen } from "./kit/screen-width.ts";
import { textOf } from "./kit/screen.tsx";

const NAMES = ["api", "billing", "core", "docs", "export", "forms", "gateway"];

/** A solution with that many projects, the first two failing and the last without an analysis. */
function show(projects: number) {
  const gateOf = (i: number): "failed" | "passed" | "none" => {
    if (i < 2) {
      return "failed";
    }

    return i === projects - 1 ? "none" : "passed";
  };

  render(
    <>
      <SolutionTabs
        label="Projects in Shop"
        tabs={[
          { id: "", name: "Solution", panel: "the whole solution" },
          ...NAMES.slice(0, projects).map((name, i) => ({
            id: name,
            name: `@shop/${name}`,
            gate: gateOf(i),
            coverage: i === 0 ? null : 80 + i,
            panel: `only ${name}`,
          })),
        ]}
      />
      <button type="button">Outside</button>
    </>,
  );
}

const sheets = () => screen.getAllByRole("tab").map((tab) => tab.getAttribute("aria-label") ?? textOf(tab));
const chosen = () => screen.getByRole("tab", { selected: true });
const panel = () => textOf(screen.getByRole("tabpanel"));
const more = () => screen.getByRole("tab", { expanded: false });
const list = () => screen.queryByRole("dialog", { name: "Projects in Shop" });
const openList = () => {
  fireEvent.click(more());

  return within(screen.getByRole("dialog", { name: "Projects in Shop" }));
};
const listed = () => within(screen.getByRole("dialog")).getAllByRole("button").map(textOf);

beforeEach(() => {
  vi.stubGlobal("matchMedia", Screen.ofWidth(1280));
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the folder of a solution", () => {
  it("has a sheet for each project while they fit", () => {
    show(5);

    expect(sheets()).toEqual([
      "Solution",
      "api, quality gate failed",
      "billing, quality gate failed",
      "core, quality gate passed",
      "docs, quality gate passed",
      "export, no analysis",
    ]);
  });

  it("gives the last sheet to the others when they are more", () => {
    show(7);

    expect(sheets()).toHaveLength(6);
    expect(sheets().at(-1)).toBe("3 more projects, 0 with a failed quality gate");
  });

  it("has fewer sheets on a phone", () => {
    vi.stubGlobal("matchMedia", Screen.ofWidth(390));
    show(7);

    expect(sheets()).toHaveLength(5);
    expect(textOf(more())).toBe("4 more");
  });

  it("keeps every sheet in its place, and goes back to the whole solution", () => {
    show(7);
    const before = sheets();

    fireEvent.click(screen.getByRole("tab", { name: /^billing/ }));
    expect(panel()).toBe("only billing");
    expect(sheets()).toEqual(before);

    fireEvent.click(screen.getByRole("tab", { name: "Solution" }));
    expect(panel()).toBe("the whole solution");
  });
});

describe("the list of the projects of a solution", () => {
  it("has them all, by their quality gate, with their coverage", () => {
    show(7);
    const dialog = openList();

    expect(dialog.getAllByRole("heading").map(textOf)).toEqual(["Failed · 2", "Passed · 4", "No analysis · 1"]);

    expect(listed()).toEqual([
      "api—",
      "billing81.0%",
      "core82.0%",
      "docs83.0%",
      "export84.0%",
      "forms85.0%",
      "gateway86.0%",
    ]);
  });

  it("puts the name of the project chosen on the last sheet only", () => {
    show(7);
    const before = sheets();

    fireEvent.click(openList().getByRole("button", { name: /^forms/ }));

    expect(panel()).toBe("only forms");
    expect(list()).toBeNull();
    expect(chosen().getAttribute("aria-label")).toBe("forms: choose another project");
    expect(document.activeElement).toBe(chosen());
    expect(sheets().slice(0, -1)).toEqual(before.slice(0, -1));
  });

  it("finds a project by a part of its name, and Enter chooses it", async () => {
    const user = userEvent.setup();

    show(7);
    openList();
    await user.keyboard("gate");
    expect(listed()).toEqual(["gateway86.0%"]);

    await user.keyboard("{Enter}");
    expect(panel()).toBe("only gateway");
  });

  it("says when no project has the name, and Enter does nothing", async () => {
    const user = userEvent.setup();

    show(7);
    openList();
    await user.keyboard("{Enter}");
    expect(list()).not.toBeNull();

    await user.keyboard("zzz{Enter}");
    expect(textOf(list())).toContain("No project matches “zzz”.");
    expect(panel()).toBe("the whole solution");
  });

  it("follows the arrows, around both ends", async () => {
    const user = userEvent.setup();

    show(7);
    openList();
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(textOf(document.activeElement)).toBe("billing81.0%");

    await user.keyboard("{ArrowUp}{ArrowUp}{ArrowUp}");
    expect(textOf(document.activeElement)).toBe("gateway86.0%");

    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(screen.getByRole("textbox"));
  });

  it("closes with Escape, its sheet, or a press or the focus outside", async () => {
    const user = userEvent.setup();

    show(7);
    openList();
    await user.keyboard("{Escape}");
    expect(list()).toBeNull();
    expect(document.activeElement).toBe(more());

    openList();
    fireEvent.click(screen.getByRole("tab", { expanded: true }));
    expect(list()).toBeNull();

    openList();
    fireEvent.pointerDown(screen.getByRole("textbox"));
    expect(list()).not.toBeNull();
    fireEvent.pointerDown(screen.getByRole("tabpanel"));
    expect(list()).toBeNull();

    openList();
    await user.click(screen.getByRole("button", { name: "Outside" }));
    expect(list()).toBeNull();
  });

  it("does not open the keyboard of a phone", () => {
    vi.stubGlobal("matchMedia", Screen.ofWidth(390));
    show(7);
    openList();

    expect(document.activeElement).toBe(list());
  });
});

describe("the names on the sheets", () => {
  it("leave out the scope that all those with one share", () => {
    expect(SheetNames.of(["Solution", "@shop/api", "@shop/core", "shop"])).toEqual(["Solution", "api", "core", "shop"]);
  });

  it("are whole with different scopes, or when two would be the same", () => {
    expect(SheetNames.of(["@shop/api", "@bank/core"])).toEqual(["@shop/api", "@bank/core"]);
    expect(SheetNames.of(["@shop/api", "api"])).toEqual(["@shop/api", "api"]);
    expect(SheetNames.of(["api", "core"])).toEqual(["api", "core"]);
  });
});
