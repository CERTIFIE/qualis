import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CloverReport, CoverageFormat, CoverageImport, GoCoverReport, JacocoReport } from "../src/index.js";

const parseJacoco = (content: string) => JacocoReport.parse(content).files;
const parseGoCover = (content: string) => GoCoverReport.parse(content).files;
const parseClover = (content: string) => CloverReport.parse(content).files;
const detectCoverageFormat = (content: string) => CoverageFormat.detect(content);
const importCoverage = CoverageImport.run.bind(CoverageImport);
const goModulePath = (goMod: string) => GoCoverReport.modulePath(goMod);

const fixtures = path.join(import.meta.dirname, "fixtures", "coverage-reports");
const fixture = (name: string) => readFileSync(path.join(fixtures, name), "utf8");

describe("JaCoCo XML", () => {
  it("reads lines and branches of every source file, inside groups too", () => {
    const files = parseJacoco(fixture("jacoco.xml"));

    expect([...files.keys()]).toEqual(["com/example/shop/Cart.java", "com/example/shop/util/Money.kt"]);
    const cart = files.get("com/example/shop/Cart.java")!;

    expect(cart.get(5)).toEqual({ hits: 1, conditions: 0, coveredConditions: 0 });
    expect(cart.get(6)).toEqual({ hits: 1, conditions: 2, coveredConditions: 1 });
    expect(cart.get(7)).toEqual({ hits: 0, conditions: 0, coveredConditions: 0 });
    expect(cart.get(9)).toEqual({ hits: 1, conditions: 2, coveredConditions: 2 });

    expect(files.get("com/example/shop/util/Money.kt")!.get(3)).toEqual({
      hits: 0,
      conditions: 2,
      coveredConditions: 0,
    });
  });
});

describe("Go coverage profile", () => {
  it("marks the lines of each block with its count and skips empty blocks", () => {
    const files = parseGoCover(fixture("coverage.out"));
    const cart = files.get("example.com/shop/api/internal/cart/cart.go")!;

    expect([...cart.keys()].sort((a, b) => a - b)).toEqual([5, 6, 7, 9, 10, 11, 12, 13]);
    expect(cart.get(6)?.hits).toBe(3);
    // Line 10 is shared by a block that ran and one that did not: it is covered.
    expect(cart.get(10)?.hits).toBe(2);
    expect(cart.get(11)?.hits).toBe(0);
    expect(cart.has(15)).toBe(false);
  });

  it("leaves out a block longer than any source file", () => {
    const files = parseGoCover("mode: set\na.go:1.1,2.2 1 1\na.go:3.1,3000000.2 1 1\n");

    expect([...(files.get("a.go")?.keys() ?? [])]).toEqual([1, 2]);
  });

  it("rejects text without a mode line", () => {
    expect(() => parseGoCover("a.go:1.1,2.2 1 1\n")).toThrow(/mode/);
  });
});

describe("Clover XML", () => {
  it("reads OpenClover statements and true/false branches, ignoring method lines", () => {
    const files = parseClover(fixture("clover-openclover.xml"));
    const cart = files.get("/build/shop/src/main/java/com/example/shop/Cart.java")!;

    expect(cart.has(5)).toBe(false);
    expect(cart.get(6)).toEqual({ hits: 3, conditions: 2, coveredConditions: 2 });
    expect(cart.get(7)).toEqual({ hits: 0, conditions: 0, coveredConditions: 0 });
    expect(cart.get(8)).toEqual({ hits: 4, conditions: 2, coveredConditions: 1 });
  });

  it("reads Istanbul cond lines as covered and uncovered branches", () => {
    const files = parseClover(fixture("clover-istanbul.xml"));
    const price = files.get("/home/ci/web/src/price.js")!;

    expect(price.has(1)).toBe(false);
    expect(price.get(2)).toEqual({ hits: 4, conditions: 3, coveredConditions: 2 });
    expect(price.get(4)?.hits).toBe(0);
  });
});

describe("format detection", () => {
  it("tells every supported format apart", () => {
    expect(detectCoverageFormat("TN:\nSF:a.ts\n")).toBe("lcov");
    expect(detectCoverageFormat(fixture("coverage.out"))).toBe("go");
    expect(detectCoverageFormat(fixture("jacoco.xml"))).toBe("jacoco");
    expect(detectCoverageFormat(fixture("clover-openclover.xml"))).toBe("clover");
    expect(detectCoverageFormat(fixture("clover-istanbul.xml"))).toBe("clover");
    expect(detectCoverageFormat('<?xml version="1.0"?><coverage><packages/></coverage>')).toBe("cobertura");
    expect(detectCoverageFormat("<CoverageSession><Modules/></CoverageSession>")).toBe("opencover");
  });
});

describe("importCoverage with the new formats", () => {
  let root: string;

  afterEach(() => rmSync(root, { recursive: true, force: true }));
  const write = (rel: string, content: string) => {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), content);
  };

  it("maps JaCoCo packages, Go import paths and Clover absolute paths to project files", async () => {
    root = mkdtempSync(path.join(tmpdir(), "qualis-coverage-"));
    write("services/api/go.mod", "module example.com/shop/api\n\ngo 1.23\n");
    // Same file name in another module: only go.mod can tell them apart.
    write("services/web/go.mod", "module example.com/shop/web\n");
    const projectFiles = new Set([
      "java/src/main/java/com/example/shop/Cart.java",
      "java/src/main/kotlin/com/example/shop/util/Money.kt",
      "services/api/internal/cart/cart.go",
      "services/api/cmd/main.go",
      "services/web/cmd/main.go",
      "web/src/price.js",
    ]);

    for (const file of projectFiles) {
      write(file, "\n");
    }

    for (const name of ["jacoco.xml", "coverage.out", "clover-istanbul.xml"]) {
      write(`reports/${name}`, fixture(name));
    }

    const reports = ["jacoco.xml", "coverage.out", "clover-istanbul.xml"].map((n) => path.join(root, "reports", n));

    const { data, warnings } = await importCoverage(reports, root, projectFiles);

    expect(warnings).toEqual([]);

    expect([...data.keys()].sort()).toEqual([
      "java/src/main/java/com/example/shop/Cart.java",
      "java/src/main/kotlin/com/example/shop/util/Money.kt",
      "services/api/cmd/main.go",
      "services/api/internal/cart/cart.go",
      "web/src/price.js",
    ]);

    expect(data.get("services/api/cmd/main.go")!.get(4)?.hits).toBe(0);
  });
});

describe("goModulePath", () => {
  it.each([
    ["module example.com/app\n\ngo 1.22\n", "example.com/app"],
    ['// tools\n  module "example.com/quoted"  \n', "example.com/quoted"],
    ['module "unterminated\n', undefined],
    ["modules example.com/x\n", undefined],
    ["go 1.22\n", undefined],
  ])("reads %j", (goMod, expected) => {
    expect(goModulePath(goMod)).toBe(expected);
  });
});
