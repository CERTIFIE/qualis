import { mkdtempSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Analyzer, SchemaValidator } from "../src/index.js";
import { CLI_DIR, write } from "./analyze-test-kit.js";

const analyze = Analyzer.analyze.bind(Analyzer);
const validate = SchemaValidator.validate.bind(SchemaValidator);

let root: string;
const cs = (name: string) => `namespace Demo;\npublic class ${name}\n{\n    public int Twice(int x) => x * 2;\n}\n`;
const v1Result = (file: string, line: number, id = "CA1822") => ({
  ruleId: id,
  level: "warning",
  message: `${id} in ${path.basename(file)}`,
  locations: [
    {
      resultFile: {
        uri: pathToFileURL(path.join(root, file)).href,
        region: { startLine: line, startColumn: 5, endLine: line, endColumn: 15 },
      },
    },
  ],
});

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), "qualis-dotnet-"));
  write(root, "src/A/A.csproj", '<Project Sdk="Microsoft.NET.Sdk" />\n');
  write(root, "src/A/Foo.cs", cs("Foo"));
  write(root, "src/A/Nested/Nested.csproj", '<Project Sdk="Microsoft.NET.Sdk" />\n');
  write(root, "src/A/Nested/Baz.cs", cs("Baz"));
  write(root, "src/B/B.csproj", '<Project Sdk="Microsoft.NET.Sdk" />\n');
  write(root, "src/B/Bar.cs", cs("Bar"));

  write(
    root,
    "src/B/Directory.Build.props",
    "<Project>\n  <PropertyGroup>\n    <!-- <ErrorLog>ignored.sarif</ErrorLog> -->\n    <ErrorLog>$(MSBuildThisFileDirectory)../../artifacts/$(MSBuildProjectName).sarif,version=2.1</ErrorLog>\n  </PropertyGroup>\n</Project>\n",
  );

  // SARIF 1.0, the default of ErrorLog, written by `dotnet build -p:ErrorLog=build.sarif` in the project folder.
  write(
    root,
    "src/A/build.sarif",
    JSON.stringify({
      version: "1.0.0",
      runs: [
        {
          tool: { name: "Compilatore Microsoft (R) Visual C#" },
          results: [
            v1Result("src/A/Foo.cs", 4),
            v1Result("src/A/Nested/Baz.cs", 4),
            v1Result("src/B/Bar.cs", 4),
            { ...v1Result("src/A/Foo.cs", 2, "CA1050"), suppressionStates: ["suppressedInSource"] },
          ],
          rules: {
            CA1822: {
              id: "CA1822",
              shortDescription: "Mark members as static",
              helpUri: "https://learn.microsoft.com/dotnet/fundamentals/code-analysis/quality-rules/ca1822",
              properties: { category: "Performance" },
            },
          },
        },
      ],
    }),
  );

  write(
    root,
    "artifacts/B.sarif",
    JSON.stringify({
      version: "2.1.0",
      runs: [
        {
          tool: {
            driver: {
              name: "Microsoft (R) Visual C# Compiler",
              rules: [{ id: "CS0219", shortDescription: { text: "Variable is assigned but its value is never used" } }],
            },
          },
          results: [
            {
              ruleId: "CS0219",
              level: "warning",
              message: { text: "unused" },
              locations: [
                {
                  physicalLocation: {
                    artifactLocation: { uri: pathToFileURL(path.join(root, "src/B/Bar.cs")).href },
                    region: { startLine: 4 },
                  },
                },
              ],
            },
          ],
        },
        {
          tool: { driver: { name: "Semgrep OSS" } },
          results: [
            {
              ruleId: "x",
              message: { text: "not a compiler" },
              locations: [
                { physicalLocation: { artifactLocation: { uri: "src/B/Bar.cs" }, region: { startLine: 1 } } },
              ],
            },
          ],
        },
      ],
    }),
  );

  const old = new Date(Date.now() - 3_600_000);

  utimesSync(path.join(root, "src/A/build.sarif"), old, old);
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

const run = (config: object) => {
  writeFileSync(
    path.join(root, "qualis.config.json"),
    JSON.stringify({ plugins: ["@qualis/plugin-csharp"], newCode: { reference: null }, ...config }),
  );

  return analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR] });
};

describe(".NET build error logs (1 of 2)", () => {
  it("imports each project's error log for the files of that project only", async () => {
    const report = await run({});

    expect(validate("report", report).errors).toEqual([]);
    expect(report.externalIssueReports).toEqual(["src/A/build.sarif", "artifacts/B.sarif"]);
    const external = report.issues
      .filter((i) => i.ruleId.startsWith("external:"))
      .map((i) => `${i.path}:${i.range.startLine}:${i.ruleId}`);

    expect(external).toEqual(["src/A/Foo.cs:4:external:roslyn:CA1822", "src/B/Bar.cs:4:external:roslyn:CS0219"]);

    expect(report.rules.find((r) => r.id === "external:roslyn:CA1822")).toMatchObject({
      name: "Mark members as static",
      external: { tool: "Compilatore Microsoft (R) Visual C#" },
    });

    const messages = report.diagnostics.map((d) => d.message).join("\n");

    expect(messages).toContain("Build error log of src/B/B.csproj: artifacts/B.sarif");
    expect(messages).toContain("2 issue(s) of build error logs on files of other projects were ignored");
    expect(messages).toContain("src/A/build.sarif is older than 1 source file(s) of src/A/A.csproj");
    expect(messages).not.toContain("older than 1 source file(s) of src/B/B.csproj");
  }, 60_000);
});

describe(".NET build error logs (2 of 2)", () => {
  it("can be turned off, and does not import a configured error log twice", async () => {
    const off = await run({ externalIssues: { dotnetErrorLogs: false } });

    expect(off.issues.filter((i) => i.ruleId.startsWith("external:"))).toEqual([]);
    const both = await run({ externalIssues: { reports: ["**/*.sarif"] } });

    expect(both.issues.filter((i) => i.ruleId.startsWith("external:")).map((i) => i.path)).toEqual([
      "src/A/Foo.cs",
      "src/B/Bar.cs",
    ]);
  }, 60_000);
});

describe("a build error log outside the project", () => {
  const outside = mkdtempSync(path.join(tmpdir(), "qualis-outside-log-"));
  const project = mkdtempSync(path.join(tmpdir(), "qualis-log-project-"));
  const read = async (trustProject: boolean) => {
    const report = await analyze({ baseDir: project, resolvePluginsFrom: [CLI_DIR], trustProject });

    return { files: report.externalIssueReports ?? [], messages: report.diagnostics.map((d) => d.message).join("\n") };
  };

  beforeAll(() => {
    write(outside, "private.sarif", "SECRET");
    write(project, "A.cs", cs("A"));

    write(
      project,
      "qualis.config.json",
      JSON.stringify({
        plugins: ["@qualis/plugin-csharp"],
        newCode: { reference: null },
        dependencies: { enabled: false },
      }),
    );
  });

  afterAll(() => {
    rmSync(outside, { recursive: true, force: true });
    rmSync(project, { recursive: true, force: true });
  });

  it("is read only when the project that declares it is trusted", async () => {
    write(
      project,
      "A.csproj",
      `<Project><PropertyGroup><ErrorLog>${outside}/private.sarif</ErrorLog></PropertyGroup></Project>\n`,
    );

    const untrusted = await read(false);

    expect(untrusted.files).toEqual([]);
    expect(untrusted.messages).toContain("The build error log of A.csproj is outside the project");
    expect(untrusted.messages).not.toContain("SECRET");
    expect((await read(true)).files).toHaveLength(1);
  });

  it.skipIf(process.platform === "win32")("is not read through a link of an untrusted project", async () => {
    write(project, "A.csproj", "<Project />\n");
    symlinkSync(path.join(outside, "private.sarif"), path.join(project, "build.sarif"));
    const { files, messages } = await read(false);

    expect(files).toEqual([]);
    expect(messages).toContain("The build error log of A.csproj is outside the project");
    expect(messages).not.toContain("SECRET");
  });
});
