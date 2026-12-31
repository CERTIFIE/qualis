import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ReportValidator } from "../lib/projects/report-validator";
import { DemoUi } from "./kit/demo-ui.ts";

let demo: DemoUi;

beforeAll(async () => {
  demo = await DemoUi.start();
});

afterAll(() => demo.stop());

describe("the demo projects", () => {
  it("are reports the UI accepts, except the two written to be refused", () => {
    const reports = readdirSync(demo.root, { recursive: true, encoding: "utf8" }).filter(
      (name) => /\.qualis\/.*\.json$/.test(name) && !name.endsWith("solution.json"),
    );
    const refused = reports.filter(
      (name) => !ReportValidator.parse(readFileSync(path.join(demo.root, name), "utf8")).ok,
    );

    expect(reports.length).toBeGreaterThan(40);
    expect(refused.sort()).toEqual(["web-shop/.qualis/history/broken.json", "web-shop/.qualis/history/other.json"]);
  });
});
