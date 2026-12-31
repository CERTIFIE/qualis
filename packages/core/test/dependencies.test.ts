import { describe, expect, it } from "vitest";
import { NpmLock, PnpmLock, ProjectFile, YarnLock, Versions } from "../src/index.js";
import { PACKAGE_LOCK, CSPROJ } from "./dependency-test-kit.js";

const parseNpmLock = NpmLock.parse.bind(NpmLock);
const parsePnpmLock = PnpmLock.parse.bind(PnpmLock);
const parseProjectFile = ProjectFile.parse.bind(ProjectFile);
const parseYarnLock = YarnLock.parse.bind(YarnLock);

describe("versions", () => {
  it("compares npm and NuGet versions", () => {
    expect(Versions.compare("4.17.15", "4.17.19")).toBeLessThan(0);
    // A NuGet version of four parts, written from its parts.
    expect(Versions.compare("1.2", [1, 2, 0, 0].join("."))).toBe(0);
    expect(Versions.compare("1.0.0-beta.2", "1.0.0-beta.10")).toBeLessThan(0);
    expect(Versions.compare("1.0.0-rc.1", "1.0.0")).toBeLessThan(0);
    expect(Versions.compare("13.0.1", "12.0.3")).toBeGreaterThan(0);
  });

  it("evaluates GitHub ranges", () => {
    expect(Versions.inGithubRange("4.17.15", ">= 3.7.0, < 4.17.19")).toBe(true);
    expect(Versions.inGithubRange("4.17.19", ">= 3.7.0, < 4.17.19")).toBe(false);
    expect(Versions.inGithubRange("1.2.3", "= 1.2.3")).toBe(true);
    expect(Versions.inGithubRange("2.0", "<= 2.0.0")).toBe(true);
  });

  it("finds the fix of an OSV range", () => {
    const events = [{ introduced: "0" }, { fixed: "1.5.0" }, { introduced: "2.0.0" }, { fixed: "2.3.1" }];

    expect(Versions.osvFix("1.0.0", events)).toBe("1.5.0");
    expect(Versions.osvFix("2.1.0", events)).toBe("2.3.1");
    expect(Versions.osvFix("1.7.0", events)).toBeUndefined();
    expect(Versions.osvFix("3.0.0", [{ introduced: "1.0.0" }])).toBeNull();
    expect(Versions.osvFix("1.0.0", [{ introduced: "0" }, { last_affected: "1.2.0" }])).toBeNull();
  });
});

describe("manifests", () => {
  it("reads npm lockfiles, skipping links, workspace members and local packages", () => {
    const packages = parseNpmLock(PACKAGE_LOCK, "package-lock.json");

    expect(packages.map((p) => `${p.name}@${p.version}`)).toEqual(["lodash@4.17.15", "express@4.21.2"]);
    expect(packages[0]).toMatchObject({ direct: true, dev: false, line: 12 });
  });

  it("reads pnpm lockfiles of versions 5, 6 and 9", () => {
    const v9 =
      "lockfileVersion: '9.0'\n\npackages:\n\n  '@babel/core@7.24.0':\n    resolution: {integrity: sha512-x}\n\n  lodash@4.17.15:\n    resolution: {integrity: sha512-y}\n\nsnapshots:\n\n  lodash@4.17.15: {}\n";

    expect(parsePnpmLock(v9, "pnpm-lock.yaml").map((p) => `${p.name}@${p.version}:${p.line}`)).toEqual([
      "@babel/core@7.24.0:5",
      "lodash@4.17.15:8",
    ]);

    const v6 =
      "lockfileVersion: '6.0'\npackages:\n  /react-dom@18.2.0(react@18.2.0):\n    dev: true\n  /react@18.2.0:\n    dev: false\n";

    expect(parsePnpmLock(v6, "x")).toMatchObject([
      { name: "react-dom", version: "18.2.0", dev: true },
      { name: "react", dev: false },
    ]);

    const v5 =
      "lockfileVersion: 5.4\npackages:\n  /@types/node/18.0.0:\n    dev: true\n  /ws/8.0.0_bufferutil@4.0.0:\n    dev: false\n";

    expect(parsePnpmLock(v5, "x").map((p) => `${p.name}@${p.version}`)).toEqual(["@types/node@18.0.0", "ws@8.0.0"]);
  });

  it("reads yarn lockfiles, classic and Berry", () => {
    const classic =
      '# yarn lockfile v1\n\n"@babel/code-frame@^7.0.0", "@babel/code-frame@^7.10.4":\n  version "7.12.13"\n  resolved "https://x"\n\nlodash@^4.17.0:\n  version "4.17.15"\n';

    expect(parseYarnLock(classic, "yarn.lock").map((p) => `${p.name}@${p.version}:${p.line}`)).toEqual([
      "@babel/code-frame@7.12.13:3",
      "lodash@4.17.15:7",
    ]);

    const berry =
      '__metadata:\n  version: 6\n\n"lodash@npm:^4.17.0":\n  version: 4.17.15\n  resolution: "lodash@npm:4.17.15"\n\n"app@workspace:.":\n  version: 0.0.0-use.local\n';

    expect(parseYarnLock(berry, "yarn.lock").map((p) => `${p.name}@${p.version}`)).toEqual(["lodash@4.17.15"]);
  });

  it("reads the package an alias of a yarn lockfile stands for", () => {
    const text =
      '"string-width-cjs@npm:string-width@^4.2.0", "string-width@^4.1.0":\n  version "4.2.3"\n\n"types@npm:@acme/types@^1.0.0":\n  version "1.0.0"\n';

    expect(parseYarnLock(text, "yarn.lock").map((p) => p.name)).toEqual(["string-width", "@acme/types"]);
  });

  it("reads .NET project files with central package versions, and reports ranges", () => {
    const central = new Map([["polly", "8.2.0"]]);
    const text = CSPROJ.replace("</ItemGroup>", '<PackageReference Include="Polly" />\n  </ItemGroup>');
    const result = parseProjectFile(text, "App.csproj", central);

    expect(result.packages.map((p) => `${p.name}@${p.version}:${p.line}`)).toEqual([
      "Newtonsoft.Json@12.0.1:3",
      "Polly@8.2.0:5",
    ]);

    expect(result.unresolved).toEqual(["Serilog [3.0,4.0)"]);
  });
});
