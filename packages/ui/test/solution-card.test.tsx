// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { ProjectView } from "../lib/projects/project-view.ts";
import type { Snapshot } from "../lib/projects/snapshot.ts";
import { DemoUi } from "./kit/demo-ui.ts";
import { linkOf, pageText, show } from "./kit/screen.tsx";

vi.mock("next/headers", async () => (await import("./kit/headers.ts")).headers);
vi.mock("next/navigation", async () => (await import("./kit/navigation.ts")).navigation);

let demo: DemoUi;
let snapshot: Snapshot;
let panels: {
  member: typeof import("../components/projects/ProjectsResults/components/SolutionCard/components/MemberPanel");
  solution: typeof import("../components/projects/ProjectsResults/components/SolutionCard/components/SolutionPanel");
  summary: typeof import("../lib/solution-summary");
};

beforeAll(async () => {
  demo = await DemoUi.start();
  const { Workspace } = await import("../lib/workspace");

  snapshot = await Workspace.store().scan();

  panels = {
    member:
      await import("../components/projects/ProjectsResults/components/SolutionCard/components/MemberPanel/index.tsx"),
    solution:
      await import("../components/projects/ProjectsResults/components/SolutionCard/components/SolutionPanel/index.tsx"),
    summary: await import("../lib/solution-summary"),
  };
});

afterAll(() => demo.stop());

/** What the list must have; the test fails with the name of what it does not. */
function named<T extends { name: string }>(list: T[], name: string): T {
  const found = list.find((one) => one.name === name);

  if (!found) {
    throw new Error(`No ${name} in the demo`);
  }

  return found;
}

const project = (name: string) => named(snapshot.projects, name);

describe("the tab of a project in the card of its solution", () => {
  const open = (shown: ProjectView) => {
    const { MemberPanel } = panels.member;

    return show(<MemberPanel solution={named(snapshot.solutions, "Platform")} project={shown} place={1} count={2} />);
  };

  it("says that the gate fails, and waits for a second analysis to draw the trend", async () => {
    await open(project("Platform worker"));

    expect(pageText()).toContain("Platform / Platform worker");
    expect(pageText()).toContain("Project 1 of 2 in the solution · main · 1 analysis");
    expect(pageText()).toContain("Its quality gate fails");
    expect(pageText()).toContain("Its quality gate fails: Reliability rating D (limit A)");
    expect(pageText()).toContain("Only Platform worker, not the whole solution");
    expect(pageText()).toContain("The trend starts from the second analysis");
    expect(linkOf(/Platform worker/)).toBe("/p/platform-worker");
  });

  it("says that the gate passes, with the trend of the project", async () => {
    await open(project("Platform API"));

    expect(pageText()).toContain("main · 34 analyses");
    expect(pageText()).toContain("Its quality gate passes");
    expect(pageText()).toContain("Issues · this project");
    expect(pageText()).not.toContain("The trend starts from the second analysis");
  });

  it("says that the project was not analysed yet", async () => {
    await open({ ...project("Platform API"), analyses: [], diagnostics: [] });

    expect(pageText()).toContain("No analyses yet");
    expect(pageText()).not.toContain("Its quality gate");
    expect(pageText()).not.toContain("Issues · this project");
  });
});

describe("the tab of a whole solution", () => {
  const open = (solution: string, members: ProjectView[]) => {
    const { SolutionPanel } = panels.solution;
    const { SolutionSummary } = panels.summary;

    return show(
      <SolutionPanel
        solution={named(snapshot.solutions, solution)}
        members={members}
        metrics={SolutionSummary.of(members.map(SolutionSummary.member))}
      />,
    );
  };

  it("names the projects that fail and counts those without an analysis", async () => {
    const legacy = { ...project("Platform API"), key: "platform-legacy", name: "Legacy", analyses: [] };

    await open("Platform", [project("Platform worker"), project("Platform API"), legacy]);

    expect(pageText()).toContain("3 projects · 1 not analysed · 35 analyses");
    expect(pageText()).toContain("1 of 2 failing: Platform worker");
  });

  it("says why they fail, and leaves the names to the tabs when they are many", async () => {
    const worker = project("Platform worker");

    await open("Platform", [worker, project("Platform API")]);
    expect(pageText()).toContain("Reliability rating D (limit A)");

    const many = Array.from({ length: 10 }, (_, i) => ({ ...worker, key: `p${i}`, name: `Part ${i}` }));

    await open("Platform", many);
    expect(pageText()).toContain("10 of 10 failing");
    expect(pageText()).toContain("Reliability rating below the limit (all)");
    expect(pageText()).not.toContain("Part 1");
  });

  it("says that every project passes", async () => {
    await open("Platform", [project("Platform API"), project("Dates")]);
    expect(pageText()).toContain("All 2 projects pass");

    await open("Libraries", [project("Dates")]);
    expect(pageText()).toContain("The only project passes");
    expect(pageText()).toContain("The trend starts from the second analysis");
  });

  it("tells no project from no analysis", async () => {
    await open("Empty suite", []);
    expect(pageText()).toContain("No projects yet");

    await open("Libraries", [{ ...project("Dates"), analyses: [] }]);
    expect(pageText()).toContain("No project has an analysis yet");
  });
});
