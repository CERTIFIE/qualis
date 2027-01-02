import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import type { Report } from "@qualis/schema";
import { EXIT, removeTempDirs, run, tempDir, write } from "./cli-test-kit.js";
import { coverage, report } from "./report-kit.js";

afterAll(removeTempDirs);

const REPORT = ".qualis/report.json";

/** A solution folder whose projects have these reports, as written by an earlier analysis. */
function solution(reports: Record<string, Report | string | null>, config?: object): string {
  const dir = tempDir();
  const members = Object.entries(reports).map(([name, content]) => {
    if (content !== null) {
      write(dir, `${name}/${REPORT}`, content);
    }

    return { path: name, key: name, name };
  });

  write(dir, ".qualis/solution.json", { schemaVersion: "1.0.0", name: "Shop", members });

  if (config) {
    write(dir, "qualis.config.json", config);
  }

  return dir;
}

function named(name: string, change: (r: Report) => void = () => undefined): Report {
  const data = report();

  data.project = { key: name, name };
  change(data);

  return data;
}

describe("qualis validate on a solution", () => {
  it("names each report that is missing, unreadable or invalid", async () => {
    const dir = solution({ a: named("a"), b: null, c: "{", d: "{}" });
    const { code, out, err } = await run(["validate"], dir);

    expect(code).toBe(EXIT.error);

    expect(out).toBe(
      '.qualis/solution.json: valid solution index "Shop" (4 projects)\na/.qualis/report.json: valid Qualis report (schema 1.0.0)\n',
    );

    expect(err).toMatch(
      /^b\/\.qualis\/report\.json: no report: analyse it\nc\/\.qualis\/report\.json: .*JSON.*\nd\/\.qualis\/report\.json: invalid report\n {2}\S/,
    );
  });

  it("says of a report that is only null what it says of the same file on its own", async () => {
    const dir = solution({ a: "null" });
    const { code, err } = await run(["validate"], dir);

    expect(code).toBe(EXIT.error);
    expect(err).toBe("a/.qualis/report.json: invalid report\n  / must be object\n");
    expect(await run(["validate", `a/${REPORT}`], dir)).toEqual({ code, out: "", err });
  });

  it("says what is wrong with the index", async () => {
    const dir = solution({ a: named("a") });

    write(dir, ".qualis/solution.json", { name: "Shop", members: [{ path: "a", key: "a", name: "a" }] });
    const { code, err } = await run(["validate"], dir);

    expect(code).toBe(EXIT.error);
    expect(err).toMatch(/^\.qualis\/solution\.json: invalid solution index\n {2}\S/);
  });

  it("prefers the folder's own report unless the folder is configured as a solution", async () => {
    const dir = solution({ a: named("a") });

    write(dir, REPORT, named("own"));
    expect((await run(["validate"], dir)).out).toBe(".qualis/report.json: valid Qualis report (schema 1.0.0)\n");
    write(dir, "qualis.config.json", { layout: "solution" });
    expect((await run(["validate"], dir)).out).toContain("valid solution index");
  });

  it("follows --config and output.dir", async () => {
    const dir = tempDir();

    write(dir, "a/out/report.json", named("a"));

    write(dir, "out/solution.json", {
      schemaVersion: "1.0.0",
      name: "Shop",
      members: [{ path: "a", key: "a", name: "a", report: "a/out/report.json" }],
    });

    const config = write(dir, "other.json", { output: { dir: "out" } });

    expect((await run(["validate", "--config", config], dir)).out).toContain("out/solution.json: valid solution index");
  });
});

describe("qualis result on a solution", () => {
  it("summarises the worst ratings, the weighted coverage and what is not analysed", async () => {
    const dir = solution({
      a: named("a", (r) => {
        r.measures.overall.coverage = coverage(50);
        r.measures.overall.ratings = { reliability: "C", security: "A", maintainability: "B" };
      }),
      bb: named("bb", (r) => {
        r.measures.overall.coverage = coverage(null);
        r.qualityGate.status = "failed";
        r.measures.overall.ratings = { reliability: "B", security: "E", maintainability: "A" };
        r.measures.overall.issues.total = 12;
      }),
      c: "[]",
    });

    expect(await run(["result"], dir)).toEqual({
      code: EXIT.error,
      err: "",
      out: [
        "",
        "Shop  3 projects · 1 of 2 quality gates failing: bb · 1 not analysed",
        "  Reliability C · Security E · Maintainability B (worst of the projects) · Coverage 50.0% (weighted)",
        "",
        "  Project  Gate  Rel Sec Mnt  Coverage  Issues  Report",
        "  a        ✓     C   A   B     50.0%       0  a/.qualis/report.json",
        "  bb       ✗     B   E   A         –      12  bb/.qualis/report.json",
        "  c        error not a Qualis report",
        "",
      ].join("\n"),
    });
  });

  it("says what the solution and each project are made of", async () => {
    const dir = solution({
      web: named("web", (r) => {
        r.project.tags = ["frontend"];
      }),
      server: named("server", (r) => {
        r.project.tags = ["backend", "api", "database"];
      }),
    });
    const { out } = await run(["result"], dir);

    expect(out).toContain("\n  Made of: frontend, backend, api, database\n");
    expect(out).toMatch(/Issues {2}Made of {17}Report\n/);
    expect(out).toContain("0  frontend                web/.qualis/report.json");
    expect(out).toContain("0  backend, api, database  server/.qualis/report.json");
  });

  it("shows no coverage without a report of it, and no ratings without a report", async () => {
    expect((await run(["result"], solution({ a: named("a") }))).out).toContain(" · Coverage no coverage report\n");

    expect((await run(["result"], solution({ a: null }))).out).toBe(
      "\nShop  1 projects · all 0 quality gates passed · 1 not analysed\n\n  Project  Gate  Rel Sec Mnt  Coverage  Issues  Report\n  a        error no report: analyse it\n",
    );
  });

  it("gives the error of a project in the JSON", async () => {
    const dir = solution({ a: named("a"), b: null });
    const { code, out } = await run(["result", "--json"], dir);
    const json = JSON.parse(out) as { solution: object; members: object[] };

    expect(code).toBe(EXIT.error);
    expect(json.solution).toEqual({ name: "Shop", index: path.join(".qualis", "solution.json") });

    expect(Object.keys(json.members[0] ?? {})).toEqual([
      "path",
      "report",
      "project",
      "analysis",
      "qualityGate",
      "measures",
    ]);

    expect(json.members[1]).toEqual({
      path: "b",
      report: path.join("b", ".qualis", "report.json"),
      error: "no report: analyse it",
    });
  });
});
