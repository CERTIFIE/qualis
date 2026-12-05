import { readFile } from "node:fs/promises";
import path from "node:path";
import fg from "fast-glob";

/** A test runner found in a project, with the command that makes it write a report Qualis reads. */
export interface TestRunnerHint {
  /** Display name, e.g. `Vitest` or `dotnet test`. */
  runner: string;
  /** Shell command, run in the project folder, that runs the tests and writes a JUnit XML or TRX report. */
  command: string;
  /** Glob patterns (relative to the project folder) that match the report the command writes. */
  reports: string[];
  /** What else the command needs, e.g. a reporter package to install. */
  note?: string;
  /** Arguments that add a coverage report to `command`, and the report they write. */
  coverage?: { args: string; reports: string[] };
}

const IGNORE = ["**/node_modules/**", "**/bin/**", "**/obj/**", "**/dist/**", "**/.*/**"];

async function readJson(file: string): Promise<Record<string, any> | null> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as Record<string, any>;
  } catch {
    return null;
  }
}

function nodeRunner(pkg: Record<string, any>): TestRunnerHint | null {
  const deps = { ...(pkg["dependencies"] ?? {}), ...(pkg["devDependencies"] ?? {}) } as Record<string, unknown>;
  const testScript = String(pkg["scripts"]?.["test"] ?? "");
  const uses = (name: string) => name in deps || new RegExp(`(^|[\\s/])${name}(\\s|$)`).test(testScript);

  if (uses("vitest")) {
    return {
      runner: "Vitest",
      command: "npx vitest run --reporter=default --reporter=junit --outputFile.junit=junit.xml",
      reports: ["junit.xml"],
      coverage: { args: "--coverage --coverage.reporter=lcov", reports: ["coverage/lcov.info"] },
    };
  }

  if (uses("jest")) {
    return {
      runner: "Jest",
      command: "npx jest --ci --reporters=default --reporters=jest-junit",
      reports: ["junit.xml"],
      coverage: { args: "--coverage --coverageReporters=lcov", reports: ["coverage/lcov.info"] },
      ...(!("jest-junit" in deps) && { note: "needs the jest-junit package (npm i -D jest-junit)" }),
    };
  }

  if (uses("mocha")) {
    return {
      runner: "Mocha",
      command: "npx mocha --reporter mocha-junit-reporter --reporter-options mochaFile=junit.xml",
      reports: ["junit.xml"],
      ...(!("mocha-junit-reporter" in deps) && { note: "needs the mocha-junit-reporter package (npm i -D mocha-junit-reporter)" }),
    };
  }

  if (/\bnode\s+(?:[^|&;]*\s)?--test\b/.test(testScript)) {
    return { runner: "node:test", command: "node --test --test-reporter=spec --test-reporter=junit --test-reporter-destination=stdout --test-reporter-destination=junit.xml", reports: ["junit.xml"] };
  }

  return null;
}

const DOTNET_TEST_PACKAGES = /Include="(Microsoft\.NET\.Test\.Sdk|xunit|xunit\.v3|NUnit|MSTest\.TestFramework|MSTest)"|Sdk="MSTest\.Sdk/i;

/**
 * The test runner of the project in `baseDir`, from its package.json (Vitest, Jest, Mocha, node:test) or its .NET
 * test projects; null when none is recognised. Only reads files: nothing is run.
 */
export async function detectTestRunner(baseDir: string): Promise<TestRunnerHint | null> {
  const pkg = await readJson(path.join(baseDir, "package.json"));
  const node = pkg ? nodeRunner(pkg) : null;

  if (node) {
    return node;
  }

  const projects = await fg(["**/*.csproj", "**/*.fsproj", "**/*.vbproj"], { cwd: baseDir, ignore: IGNORE, deep: 4, followSymbolicLinks: false });

  for (const project of projects.sort()) {
    let content: string;

    try {
      content = await readFile(path.join(baseDir, project), "utf8");
    } catch {
      continue;
    }

    if (DOTNET_TEST_PACKAGES.test(content)) {
      return {
        runner: "dotnet test",
        command: "dotnet test --logger trx --results-directory TestResults",
        reports: ["TestResults/*.trx"],
        coverage: { args: '--collect:"XPlat Code Coverage"', reports: ["TestResults/*/coverage.cobertura.xml"] },
      };
    }
  }

  return null;
}
