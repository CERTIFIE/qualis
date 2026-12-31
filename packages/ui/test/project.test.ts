import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PageQuery } from "../lib/page-query";
import { ProjectLinks } from "../lib/project-links";
import { DemoUi } from "./kit/demo-ui.ts";

vi.mock("next/headers", async () => (await import("./kit/headers.ts")).headers);

let demo: DemoUi;
let loader: typeof import("../lib/project-loader").ProjectLoader;

beforeAll(async () => {
  demo = await DemoUi.start();
  loader = (await import("../lib/project-loader")).ProjectLoader;
});

afterAll(() => demo.stop());

/** The project with its analysis; fails when it has none. */
async function loaded(slug: string, a?: string) {
  const result = await loader.load(slug, { a });

  if ("empty" in result) {
    throw new Error(`${slug} has no analysis`);
  }

  return result;
}

describe("search parameters", () => {
  it("reads the first value of a parameter, and a list without its empty parts", () => {
    expect(PageQuery.value({ q: ["a", "b"] }, "q")).toBe("a");
    expect(PageQuery.value({}, "q")).toBeUndefined();
    expect(PageQuery.list({ type: "bug,,code-smell" }, "type")).toEqual(["bug", "code-smell"]);
    expect(PageQuery.list({}, "type")).toEqual([]);
  });

  it("writes a list that it reads back, whatever the values contain", () => {
    for (const values of [["a,b.ts", "c.ts"], ["a\\", "b"], ["\\,", ",,"], ["50%,2C"], ["a\\b.ts"]]) {
      const text = PageQuery.listValue(values);

      expect(PageQuery.list({ file: text ?? undefined }, "file")).toEqual(values);
    }

    expect(PageQuery.listValue([])).toBeNull();
    expect(PageQuery.listValue(["a.ts", "b.ts"])).toBe("a.ts,b.ts");
    expect(PageQuery.list({ file: "a\\b.ts,c.ts" }, "file")).toEqual(["a\\b.ts", "c.ts"]);
  });

  it("builds the URL of a page without the parameters that have no value", () => {
    expect(ProjectLinks.to("web shop")).toBe("/p/web%20shop");

    expect(ProjectLinks.to("a", "file", { path: "x y.ts", line: 0, a: null, q: "", n: undefined })).toBe(
      "/p/a/file?path=x+y.ts&line=0",
    );
  });
});

describe("a project", () => {
  it("opens on its latest analysis, which the links do not name", async () => {
    const { project, analysis, analysisParam } = await loaded("web-shop");

    expect(project.analyses).toHaveLength(4);
    expect(analysis.finishedAt).toBe("2026-11-30T10:00:00.000Z");
    expect(analysisParam).toBeUndefined();
  });

  it("opens on an older analysis when asked, and on the latest for one it does not have", async () => {
    const older = "web-shop-2026-11-17T10:00:00.000Z";
    const { project, analysis, analysisParam } = await loaded("web-shop", older);

    expect(analysis.id).toBe(older);
    expect(analysisParam).toBe(older);

    expect(loader.history(project, analysis).map((p) => [p.finishedAt.slice(0, 10), p.gate])).toEqual([
      ["2026-11-10", "passed"],
      ["2026-11-17", "failed"],
    ]);

    expect((await loaded("web-shop", "nope")).analysisParam).toBeUndefined();
  });

  it("is not found when no folder has it", async () => {
    await expect(loader.load("nope", {})).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  });

  it("is empty when its analyses are gone, and not found when the report is gone meanwhile", async () => {
    const { Workspace } = await import("../lib/workspace");
    const { project } = await loaded("web-shop");
    const found = vi.spyOn(Workspace.store(), "project").mockResolvedValue({ ...project, analyses: [] });

    expect(await loader.load("web-shop", {})).toMatchObject({ empty: true });
    found.mockRestore();

    const report = vi.spyOn(Workspace.store(), "report").mockResolvedValue(undefined);

    await expect(loader.load("web-shop", {})).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
    report.mockRestore();
  });
});
