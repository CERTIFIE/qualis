import type { EnvironmentReport } from "@qualis/schema";
import { describe, expect, it } from "vitest";
import { ReportSummary } from "../src/report/report-summary.js";
import { SolutionSummary } from "../src/solution/solution-summary.js";
import { report } from "./report-kit.js";

const at = (...places: string[]) =>
  places.map((place) => {
    const [path = "", line] = place.split(":");

    return { path, line: Number(line) };
  });

const ENVIRONMENT: EnvironmentReport = {
  variables: [
    { name: "DATABASE_URL", hasDefault: false, isNew: false, references: at("src/db.ts:3", "src/job.ts:8") },
    { name: "MAIL_KEY", hasDefault: false, isNew: true, references: at("src/mail.ts:1") },
    { name: "PORT", hasDefault: true, isNew: false, references: at("src/main.ts:2") },
  ],
  unnamedReads: at(...[1, 2, 3, 4, 5, 6, 7].map((n) => `src/env.ts:${n}`)),
};

const summary = (environment?: EnvironmentReport) =>
  ReportSummary.text({ ...report(), ...(environment && { environment }) }, []);

describe("the environment variables in the summary", () => {
  it("lists all of them, with the new ones and the places", () => {
    expect(summary(ENVIRONMENT)).toContain(
      [
        "Environment variables  3 read by the code, 1 added by the new code",
        "  Make sure that they all have a value in the environment you deploy to.",
        "  No default in the code",
        "        DATABASE_URL  src/db.ts:3 (+1)",
        "    new MAIL_KEY      src/mail.ts:1",
        "  With a default in the code",
        "        PORT          src/main.ts:2",
        "  Variables read without writing their name, to check by hand: src/env.ts:1, src/env.ts:2, src/env.ts:3, src/env.ts:4, src/env.ts:5 and 2 more",
      ].join("\n"),
    );
  });

  it("says nothing without variables, or for a report of an older version", () => {
    expect(summary({ variables: [], unnamedReads: [] })).not.toContain("Environment");
    expect(summary()).not.toContain("Environment");
  });

  it("does not ask to set variables when none has a name", () => {
    const text = summary({ variables: [], unnamedReads: at("src/env.ts:1") });

    expect(text).toContain("to check by hand: src/env.ts:1");
    expect(text).not.toContain("Make sure");
  });

  it("escapes what comes from the report", () => {
    expect(summary({ variables: [], unnamedReads: at("a\u001b[2J.ts:1") })).not.toContain("\u001b[2J");
  });

  it("puts the variables of the projects of a solution together", () => {
    const second: EnvironmentReport = {
      variables: [{ name: "PORT", hasDefault: false, isNew: true, references: at("a.ts:1") }],
      unnamedReads: [],
    };
    const member = (path: string, environment: EnvironmentReport) => ({
      path,
      name: path,
      written: [],
      report: { ...report(), environment },
    });
    const failed = { path: "broken", name: "broken", written: [], report: null, error: "no" };
    const text = SolutionSummary.text("Suite", [member("api", ENVIRONMENT), member(".", second), failed]);

    expect(text).toContain("3 read by the code, 2 added by the new code");
    expect(text).toContain("new PORT          api/src/main.ts:2 (+1)");
  });
});
