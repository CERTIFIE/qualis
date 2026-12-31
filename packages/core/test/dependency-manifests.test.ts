import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ManifestScanner, NpmLock, NugetLock, PackagesConfig, ProjectAssets, ProjectFile } from "../src/index.js";

let root: string;

function write(file: string, content: string): void {
  const full = path.join(root, file);

  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content);
}

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "qualis-manifests-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("NpmLock", () => {
  it("reads the dependency tree of lockfile version 1", () => {
    const text = JSON.stringify(
      {
        lockfileVersion: 1,
        dependencies: {
          lodash: { version: "4.17.15", resolved: "https://npm.example.com/lodash.tgz", dev: true },
          express: { version: "4.17.1", dependencies: { qs: { version: "6.7.0" } } },
          local: { version: "file:../local" },
        },
      },
      null,
      2,
    );

    const packages = NpmLock.parse(text, "package-lock.json");

    expect(packages.map((p) => [p.name, p.version, p.direct, p.dev, p.registry])).toEqual([
      ["lodash", "4.17.15", undefined, true, "npm.example.com"],
      ["express", "4.17.1", undefined, false, undefined],
      ["qs", "6.7.0", false, false, undefined],
    ]);

    expect(packages[2]?.line).toBeGreaterThan(packages[1]?.line ?? 0);
  });

  it("reads the aliases of lockfile version 1, and what an unpublished package brings", () => {
    const text = JSON.stringify({
      dependencies: {
        "old-lodash": { version: "npm:lodash@4.17.15" },
        tool: { version: "git+https://example.com/tool.git#1", dependencies: { qs: { version: "6.7.0" } } },
      },
    });

    expect(NpmLock.parse(text, "package-lock.json").map((p) => `${p.name}@${p.version}`)).toEqual([
      "lodash@4.17.15",
      "qs@6.7.0",
    ]);
  });

  it("keeps one package per name and version, direct and production when any occurrence is", () => {
    const text = JSON.stringify({
      lockfileVersion: 3,
      packages: {
        "": { dependencies: { a: "^1.0.0" } },
        "node_modules/a": { version: "1.0.0", dev: true },
        "node_modules/b/node_modules/a": { version: "1.0.0" },
        "node_modules/linked": { link: true, resolved: "packages/linked" },
        "node_modules/git": { version: "1.0.0", resolved: "git+https://example.com/git.git" },
      },
    });

    expect(NpmLock.parse(text, "package-lock.json")).toEqual([
      {
        ecosystem: "npm",
        name: "a",
        version: "1.0.0",
        manifest: "package-lock.json",
        line: 1,
        direct: true,
        dev: false,
      },
    ]);
  });
});

describe("NuGet manifests", () => {
  it("reads packages.lock.json, skipping project references and ranges", () => {
    const text = JSON.stringify(
      {
        version: 1,
        dependencies: {
          "net8.0": {
            "Newtonsoft.Json": { type: "Direct", resolved: "12.0.1" },
            "System.Memory": { type: "Transitive", resolved: "4.5.0" },
            Other: { type: "Project" },
            Floating: { type: "Direct", resolved: "[1.0, 2.0)" },
          },
        },
      },
      null,
      2,
    );

    const packages = NugetLock.parse(text, "packages.lock.json");

    expect(packages.map((p) => [p.name, p.version, p.direct])).toEqual([
      ["Newtonsoft.Json", "12.0.1", true],
      ["System.Memory", "4.5.0", false],
    ]);

    expect(packages[0]?.line).toBe(5);
  });

  it("reads project.assets.json: packages only, direct ones from the frameworks", () => {
    const assets = ProjectAssets.parse(
      JSON.stringify({
        libraries: {
          "Newtonsoft.Json/12.0.1": { type: "package" },
          "System.Memory/4.5.0": { type: "package" },
          "Other/1.0.0": { type: "project" },
          "Odd/latest": { type: "package" },
        },
        project: {
          restore: { projectPath: "/repo/App/App.csproj" },
          frameworks: { "net8.0": { dependencies: { "newtonsoft.json": {} } } },
        },
      }),
    );

    expect(assets).toEqual({
      projectPath: "/repo/App/App.csproj",
      packages: [
        { ecosystem: "NuGet", name: "Newtonsoft.Json", version: "12.0.1", direct: true },
        { ecosystem: "NuGet", name: "System.Memory", version: "4.5.0", direct: false },
      ],
    });

    expect(ProjectAssets.parse("{}")).toEqual({ projectPath: null, packages: [] });
  });

  it("reads packages.config, with development dependencies", () => {
    const text = `<?xml version="1.0"?>
<packages>
  <package id="jQuery" version="3.4.1" />
  <package id="NUnit" version="3.12.0" developmentDependency="true" />
  <package id="Broken" />
</packages>`;

    expect(PackagesConfig.parse(text, "packages.config")).toEqual([
      { ecosystem: "NuGet", name: "jQuery", version: "3.4.1", manifest: "packages.config", line: 3, direct: true },
      {
        ecosystem: "NuGet",
        name: "NUnit",
        version: "3.12.0",
        manifest: "packages.config",
        line: 4,
        direct: true,
        dev: true,
      },
    ]);
  });

  it("reads central package versions and the references that use them", () => {
    const central = ProjectFile.centralVersions(`<Project>
  <ItemGroup>
    <PackageVersion Include="Serilog" Version="2.10.0" />
    <PackageVersion Include="NoVersion" />
  </ItemGroup>
</Project>`);

    expect([...central]).toEqual([["serilog", "2.10.0"]]);

    const project = ProjectFile.parse(
      `<Project>
  <ItemGroup>
    <PackageReference Include="Serilog" />
    <PackageReference Include="Pinned" Version="[1.2.3]" />
    <PackageReference Include="Ranged" Version="1.*" />
    <PackageReference Include="Missing" />
    <PackageReference Version="1.0.0" />
  </ItemGroup>
</Project>`,
      "App.csproj",
      central,
    );

    expect(project.packages.map((p) => [p.name, p.version])).toEqual([
      ["Serilog", "2.10.0"],
      ["Pinned", "1.2.3"],
    ]);

    expect(project.unresolved).toEqual(["Ranged 1.*", "Missing"]);
  });
});

describe("ManifestScanner with .NET projects", () => {
  const csproj = (version: string) =>
    `<Project><ItemGroup><PackageReference Include="Serilog" Version="${version}" /></ItemGroup></Project>`;

  it("prefers the NuGet lockfile, then the restored packages, then the project file", async () => {
    write("Locked/Locked.csproj", csproj("2.10.0"));

    write(
      "Locked/packages.lock.json",
      JSON.stringify({ dependencies: { "net8.0": { Serilog: { type: "Direct", resolved: "2.10.0" } } } }),
    );

    write("Restored/Restored.csproj", csproj("2.10.0"));

    write(
      "Restored/obj/project.assets.json",
      JSON.stringify({
        libraries: { "Serilog/2.10.0": { type: "package" }, "System.Memory/4.5.0": { type: "package" } },
        project: { frameworks: { "net8.0": { dependencies: { Serilog: {} } } } },
      }),
    );

    write("Plain/Plain.csproj", csproj("2.10.0"));
    write("Ranged/Ranged.csproj", csproj("2.*"));
    write("Legacy/packages.config", `<packages><package id="jQuery" version="3.4.1" /></packages>`);

    const scan = await ManifestScanner.scan(root, []);

    expect(scan.manifests.map((m) => [m.path, m.kind, m.packages.length])).toEqual([
      ["Legacy/packages.config", "packages.config", 1],
      ["Locked/packages.lock.json", "NuGet lockfile", 1],
      ["Plain/Plain.csproj", ".NET project file", 1],
      ["Restored/Restored.csproj", "restored .NET project (obj/project.assets.json)", 2],
    ]);

    expect(scan.manifests[3]?.packages.map((p) => p.line)).toEqual([1, 1]);

    expect(scan.notes.map((n) => [n.level, n.path])).toEqual([
      ["info", "Plain/Plain.csproj"],
      ["warning", "Ranged/Ranged.csproj"],
    ]);
  });

  it("uses central package management and reports what it cannot read", async () => {
    write(
      "Directory.Packages.props",
      `<Project><ItemGroup><PackageVersion Include="Serilog" Version="2.10.0" /></ItemGroup></Project>`,
    );

    write("App/App.csproj", `<Project><ItemGroup><PackageReference Include="Serilog" /></ItemGroup></Project>`);
    write("Broken/obj/project.assets.json", "{ not json");
    write("Bad/packages.lock.json", "{ not json");

    const scan = await ManifestScanner.scan(root, []);

    expect(scan.manifests.map((m) => [m.path, m.packages[0]?.version])).toEqual([["App/App.csproj", "2.10.0"]]);

    expect(scan.notes.filter((n) => n.level === "warning").map((n) => n.path)).toEqual([
      "Broken/obj/project.assets.json",
      "Bad/packages.lock.json",
    ]);
  });

  it("reads the project an assets file names, and skips one with a lockfile", async () => {
    write("src/App/App.csproj", csproj("2.10.0"));
    write("src/App/packages.lock.json", JSON.stringify({ dependencies: {} }));

    write(
      "build/obj/project.assets.json",
      JSON.stringify({
        libraries: { "Serilog/2.10.0": { type: "package" } },
        project: { restore: { projectPath: path.join(root, "src/App/App.csproj") } },
      }),
    );

    const scan = await ManifestScanner.scan(root, []);

    expect(scan.manifests.map((m) => m.kind)).toEqual(["NuGet lockfile"]);
  });
});

describe("a package.json that is not an object", () => {
  it.each(["null", "[]", "3"])("is no manifest: %s", async (text) => {
    write("package.json", text);

    expect((await ManifestScanner.scan(root, [])).manifests).toEqual([]);
  });
});
