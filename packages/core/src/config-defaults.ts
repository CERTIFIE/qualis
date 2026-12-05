// Default values of the configuration: plugins, excludes, test sources and quality gate.
import fg from "fast-glob";
import type { GateCondition, PluginReference } from "@qualis/schema";
import type { ResolvedConfig } from "./config-model.js";

export const CONFIG_FILE_NAMES = ["qualis.config.json", ".qualis.json"] as const;

export const DEFAULT_PLUGINS: PluginReference[] = [
  "@qualis/plugin-typescript",
  "@qualis/plugin-csharp",
  "@qualis/plugin-eslint",
  "@qualis/plugin-roslyn",
];

/**
 * Bundled plugins that run code of the analysed project when it is trusted, because they load it with its own build
 * system: the plugin, the files that make it build, and what it does. Without trust they fall back to what they can
 * do without running anything (see PluginFactoryContext in @qualis/plugin-api).
 */
export const PROJECT_BUILDING_PLUGINS: ReadonlyArray<readonly [plugin: string, files: string[], what: string]> = [
  ["@qualis/plugin-roslyn", ["**/*.csproj", "**/*.sln", "**/*.slnx"], "dotnet restore and MSBuild load the projects, running their build files"],
];

/** The bundled plugins of `config` that would load the project with its build system, when it has such files. */
export function projectBuilds(config: Pick<ResolvedConfig, "baseDir" | "plugins">): string[] {
  const found: string[] = [];

  for (const [plugin, patterns, what] of PROJECT_BUILDING_PLUGINS) {
    if (!config.plugins.includes(plugin)) {
      continue;
    }

    const files = fg.sync(patterns, { cwd: config.baseDir, deep: 6, onlyFiles: true, ignore: ["**/node_modules/**", "**/bin/**", "**/obj/**", "**/.git/**"] });

    if (files.length > 0) {
      found.push(`${plugin}: ${what} (${files.length > 1 ? `${files[0]} and ${files.length - 1} more` : files[0]})`);
    }
  }

  return found;
}

/** Always excluded, in addition to `exclude` from the configuration. */
export const BUILT_IN_EXCLUDES = [
  "**/node_modules/**",
  "**/.git/**",
  "**/.qualis/**",
  "**/dist/**",
  "**/build/**",
  "**/out/**",
  "**/coverage/**",
  "**/bin/**",
  "**/obj/**",
  "**/*.min.js",
  "**/*.Designer.cs",
  "**/*.g.cs",
  "**/*.g.i.cs",
];

/**
 * Test code: test files, test folders and test projects, and their helpers.
 * Analysed and listed, but left out of the size, complexity, duplication and
 * coverage measures; rules apply to it according to their scope.
 */
export const DEFAULT_TEST_SOURCES = [
  "**/*.test.*",
  "**/*.spec.*",
  "**/__tests__/**",
  "**/__mocks__/**",
  "**/test/**",
  "**/tests/**",
  "**/*.Tests/**",
  "**/*.UnitTests/**",
  "**/*.IntegrationTests/**",
  "**/*Tests.cs",
];

/** Files not expected to appear in coverage reports, besides the test code: declarations and configuration files. */
export const DEFAULT_COVERAGE_EXCLUDES = ["**/*.d.ts", "**/*.config.{js,cjs,mjs,ts,cts,mts}"];

/**
 * Default quality gate. Conditions on new code focus the gate on what the
 * current change introduces; the overall conditions stop releases with
 * blocker issues, critical vulnerabilities (code or dependencies), failing
 * tests or files that could not be analysed.
 */
export const DEFAULT_QUALITY_GATE: { name: string; conditions: GateCondition[] } = {
  name: "Qualis default",
  conditions: [
    { metric: "reliabilityRating", scope: "new", operator: "gt", threshold: "A" },
    { metric: "securityRating", scope: "new", operator: "gt", threshold: "A" },
    { metric: "maintainabilityRating", scope: "new", operator: "gt", threshold: "A" },
    { metric: "coverage", scope: "new", operator: "lt", threshold: 80 },
    { metric: "duplicatedLinesDensity", scope: "new", operator: "gt", threshold: 3 },
    { metric: "blockerIssues", scope: "overall", operator: "gt", threshold: 0 },
    // A critical (D) or blocker (E) vulnerability anywhere, in the code or in a dependency, also on the default
    // branch where there is no new code: a known critical CVE must not pass the gate.
    { metric: "securityRating", scope: "overall", operator: "gt", threshold: "C" },
    { metric: "testFailures", scope: "overall", operator: "gt", threshold: 0 },
    // Files the analysis could not read are missing from every measure: the result is not the project's.
    { metric: "failedFiles", scope: "overall", operator: "gt", threshold: 0 },
  ],
};
