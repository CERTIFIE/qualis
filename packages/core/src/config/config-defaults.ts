import fg from "fast-glob";
import type { GateCondition, PluginReference } from "@qualis/schema";
import type { ResolvedConfig } from "./resolved-config.js";

/** What a configuration gets when it does not say. */
export class ConfigDefaults {
  static readonly FILE_NAMES = ["qualis.config.json", ".qualis.json"] as const;

  static readonly PLUGINS: PluginReference[] = [
    "@qualis/plugin-typescript",
    "@qualis/plugin-csharp",
    "@qualis/plugin-ruby",
    "@qualis/plugin-eslint",
    "@qualis/plugin-roslyn",
    "@qualis/plugin-rubocop",
  ];

  /**
   * Bundled plugins that run code of the analysed project when it is trusted, because they load it with its own build
   * system: the plugin, the files that make it build, and what it does. Without trust they fall back to what they can
   * do without running anything (see PluginFactoryContext in @qualis/plugin-api).
   */
  static readonly PROJECT_BUILDING_PLUGINS: ReadonlyArray<readonly [plugin: string, files: string[], what: string]> = [
    [
      "@qualis/plugin-roslyn",
      ["**/*.csproj", "**/*.sln", "**/*.slnx"],
      "dotnet restore and MSBuild load the projects, running their build files",
    ],
  ];

  /**
   * Always excluded, in addition to `exclude` from the configuration. Folders whose name sources have too are not here:
   * see OutputFolders.
   */
  static readonly BUILT_IN_EXCLUDES = [
    "**/node_modules/**",
    "**/.git/**",
    "**/.qualis/**",
    "**/dist/**",
    "**/out/**",
    "**/obj/**",
    "**/*.min.js",
    "**/*.Designer.cs",
    "**/*.g.cs",
    "**/*.g.i.cs",
    "**/vendor/bundle/**",
    "**/db/schema.rb",
  ];

  /**
   * Test code: test files, test folders and test projects, and their helpers.
   * Analysed and listed, but left out of the size, complexity, duplication and
   * coverage measures; rules apply to it according to their scope.
   */
  static readonly TEST_SOURCES = [
    "**/*.test.*",
    "**/*.spec.*",
    "**/__tests__/**",
    "**/__mocks__/**",
    "**/test/**",
    "**/tests/**",
    "**/e2e/**",
    "**/cypress/**",
    "**/*.cy.*",
    "**/*.Tests/**",
    "**/*.UnitTests/**",
    "**/*.IntegrationTests/**",
    "**/*Tests.cs",
    "**/spec/**/*.rb",
    "**/*_spec.rb",
    "**/*_test.rb",
  ];

  /** Files not expected to appear in coverage reports, besides the test code: declarations and configuration files. */
  static readonly COVERAGE_EXCLUDES = [
    "**/*.d.ts",
    "**/*.config.{js,cjs,mjs,ts,cts,mts}",
    "**/*.{gemspec,rake,ru}",
    "**/config/{application,boot,environment,importmap,puma,routes}.rb",
    "**/config/{environments,initializers}/**/*.rb",
    "**/db/{migrate/**/*,seeds}.rb",
  ];

  /**
   * Default quality gate. On new code, the industry's usual defaults: no new issue, no new security hotspot, coverage
   * of at least 80% and at most 3% of duplicated lines. Overall, it stops releases with critical vulnerabilities (code
   * or dependencies), failing tests or files that could not be analysed.
   */
  static readonly QUALITY_GATE: { name: string; conditions: GateCondition[] } = {
    name: "Qualis default",
    conditions: [
      { metric: "issues", scope: "new", operator: "gt", threshold: 0 },
      { metric: "securityHotspots", scope: "new", operator: "gt", threshold: 0 },
      { metric: "coverage", scope: "new", operator: "lt", threshold: 80 },
      { metric: "duplicatedLinesDensity", scope: "new", operator: "gt", threshold: 3 },
      // A critical (D) or blocker (E) vulnerability anywhere, in the code or in a dependency, also on the default
      // branch where there is no new code: a known critical CVE must not pass the gate.
      { metric: "securityRating", scope: "overall", operator: "gt", threshold: "C" },
      { metric: "testFailures", scope: "overall", operator: "gt", threshold: 0 },
      // Files the analysis could not read are missing from every measure: the result is not the project's.
      { metric: "failedFiles", scope: "overall", operator: "gt", threshold: 0 },
    ],
  };

  /** The bundled plugins of `config` that would load the project with its build system, when it has such files. */
  static projectBuilds(config: Pick<ResolvedConfig, "baseDir" | "plugins">): string[] {
    const found: string[] = [];

    for (const [plugin, patterns, what] of ConfigDefaults.PROJECT_BUILDING_PLUGINS) {
      const files = config.plugins.includes(plugin)
        ? fg.sync(patterns, {
            cwd: config.baseDir,
            deep: 6,
            onlyFiles: true,
            ignore: ["**/node_modules/**", "**/bin/**", "**/obj/**", "**/.git/**"],
          })
        : [];
      const [first] = files;

      if (first !== undefined) {
        const which = files.length > 1 ? `${first} and ${files.length - 1} more` : first;

        found.push(`${plugin}: ${what} (${which})`);
      }
    }

    return found;
  }
}
