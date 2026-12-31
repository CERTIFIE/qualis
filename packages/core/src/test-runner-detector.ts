import { readFile } from "node:fs/promises";
import path from "node:path";
import fg from "fast-glob";
import type { TestRunnerHint } from "./test-runner-hint.js";

/** The parts of a package.json the detection reads. */
type PackageManifest = {
  dependencies?: Record<string, unknown>;
  devDependencies?: Record<string, unknown>;
  scripts?: Record<string, unknown>;
};

/**
 * The test runner of a project, from its package.json (Vitest, Jest, Mocha, node:test) or its .NET test projects.
 * Only reads files: nothing is run.
 */
export class TestRunnerDetector {
  private static readonly IGNORE = ["**/node_modules/**", "**/bin/**", "**/obj/**", "**/dist/**", "**/.*/**"];

  private static readonly DOTNET_TEST_PACKAGES =
    /Include="(Microsoft\.NET\.Test\.Sdk|xunit|xunit\.v3|NUnit|MSTest\.TestFramework|MSTest)"|Sdk="MSTest\.Sdk/i;

  /** The test runner of the project in `baseDir`; null when none is recognised. */
  static async detect(baseDir: string): Promise<TestRunnerHint | null> {
    const pkg = await TestRunnerDetector.readJson(path.join(baseDir, "package.json"));
    const node = pkg ? TestRunnerDetector.nodeRunner(pkg) : null;

    return node ?? TestRunnerDetector.dotnetRunner(baseDir);
  }

  private static async readJson(file: string): Promise<PackageManifest | null> {
    try {
      const data: unknown = JSON.parse(await readFile(file, "utf8"));

      return typeof data === "object" && data !== null ? data : null;
    } catch {
      return null;
    }
  }

  /**
   * Whether a script runs `node … --test`: in one of its commands (split at `|`, `&`, `;`), a `node` program followed
   * by a `--test` option. Words are compared whole, so the check is linear in the script.
   */
  private static runsNodeTest(script: string): boolean {
    return script.split(/[|&;]/).some((command) => {
      const words = command.trim().split(/\s+/);
      const node = words.findIndex((w) => w === "node" || w.endsWith("/node"));

      return node !== -1 && words.slice(node + 1).some((w) => w === "--test" || /^--test[^\w]/.test(w));
    });
  }

  private static nodeRunner(pkg: PackageManifest): TestRunnerHint | null {
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    const test = pkg.scripts?.["test"];
    const testScript = typeof test === "string" ? test : "";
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
        ...(!("mocha-junit-reporter" in deps) && {
          note: "needs the mocha-junit-reporter package (npm i -D mocha-junit-reporter)",
        }),
      };
    }

    if (TestRunnerDetector.runsNodeTest(testScript)) {
      return {
        runner: "node:test",
        command:
          "node --test --test-reporter=spec --test-reporter=junit --test-reporter-destination=stdout --test-reporter-destination=junit.xml",
        reports: ["junit.xml"],
      };
    }

    return null;
  }

  /** `dotnet test` when a .NET project (at most four folders deep) references a test framework. */
  private static async dotnetRunner(baseDir: string): Promise<TestRunnerHint | null> {
    const projects = await fg(["**/*.csproj", "**/*.fsproj", "**/*.vbproj"], {
      cwd: baseDir,
      ignore: TestRunnerDetector.IGNORE,
      deep: 4,
      followSymbolicLinks: false,
    });

    for (const project of projects.sort()) {
      const content = await readFile(path.join(baseDir, project), "utf8").catch(() => "");

      if (TestRunnerDetector.DOTNET_TEST_PACKAGES.test(content)) {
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
}
