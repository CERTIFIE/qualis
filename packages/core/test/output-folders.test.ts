import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConfigResolver, FileDiscovery } from "../src/index.js";
import { VersionedFiles } from "../src/analysis/versioned-files.js";
import { git, write } from "./analyze-test-kit.js";

let root: string;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "qualis-outputs-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function files(...names: string[]) {
  for (const name of names) {
    write(root, name, "export const a = 1;\n");
  }
}

/** The code of the project that is analysed. */
async function analysed(extra: object = {}): Promise<string[]> {
  const config = ConfigResolver.resolve(root, { include: ["**/*.{ts,js,mjs,cs}"], ...extra }, null);
  const { files: found } = await FileDiscovery.discover(root, config);

  return found.map((file) => file.path);
}

describe("sources in folders named bin, build and coverage, in a git repository", () => {
  beforeEach(() => {
    git(root, "init", "-q");
  });

  it("analyses the folders git tracks, also beside a manifest", async () => {
    files("package.json", "bin/cli.mjs", "build/tasks.ts", "src/coverage/lcov.ts", "src/app.ts");
    git(root, "add", ".");

    expect(await analysed()).toEqual(["bin/cli.mjs", "build/tasks.ts", "src/app.ts", "src/coverage/lcov.ts"]);
  });

  it("analyses a new file in a folder git tracks, and a new folder away from the manifests", async () => {
    files("package.json", "bin/cli.mjs");
    git(root, "add", ".");
    files("bin/new.mjs", "src/coverage/new.ts");

    expect(await analysed()).toEqual(["bin/cli.mjs", "bin/new.mjs", "src/coverage/new.ts"]);
  });

  it("skips outputs that .gitignore does not name", async () => {
    files("package.json", "src/app.ts", "android/app/build.gradle", "src/App/App.csproj");
    git(root, "add", ".");
    files("build/app.js", "coverage/sorter.js", "android/app/build/gen.js", "src/App/bin/Debug/Gen.cs");

    expect(await analysed()).toEqual(["src/app.ts"]);
  });

  it("does not take a folder for sources because of a hidden file", async () => {
    files("package.json", "build/.gitkeep");
    git(root, "add", ".");
    files("build/app.js");

    expect(await analysed()).toEqual([]);
  });

  it.each([
    ["source maps", "build/main.js.map", "build/main.js"],
    ["a coverage report", "coverage/lcov.info", "coverage/lcov-report/sorter.js"],
    ["the pages of a coverage report", "coverage/block-navigation.js", "coverage/sorter.js"],
    ["assemblies", "bin/App.dll", "bin/app.js"],
  ])("skips outputs in the repository: %s", async (_, generated, code) => {
    files(generated, code);
    git(root, "add", ".");

    expect(await analysed()).toEqual([]);
  });

  it("skips only the outputs inside a folder of sources", async () => {
    files("bin/cli.mjs", "bin/Debug/App.dll", "bin/Debug/net8.0/gen.js", "src/app.js", "src/app.js.map");
    git(root, "add", ".");

    expect(await analysed()).toEqual(["bin/cli.mjs", "src/app.js"]);
  });

  it("skips an ignored folder also when the other ignored files are analysed", async () => {
    files("src/app.ts", "src/gen/a.ts", "src/build/b.ts");
    write(root, ".gitignore", "src/gen/\nsrc/build/\n");
    git(root, "add", ".");

    expect(await analysed({ respectGitignore: false })).toEqual(["src/app.ts", "src/gen/a.ts"]);
  });

  it("still skips what the configuration excludes", async () => {
    files("bin/cli.mjs", "src/app.ts");
    git(root, "add", ".");

    expect(await analysed({ exclude: ["bin/**"] })).toEqual(["src/app.ts"]);
  });

  it("looks for secrets in the outputs too", async () => {
    files("build/main.js", "build/main.js.map");
    git(root, "add", ".");
    const found = await VersionedFiles.discover(root, ConfigResolver.resolve(root, {}, null));

    expect(found.files.map((file) => file.path)).toEqual(["build/main.js", "build/main.js.map"]);
  });
});

describe("sources in folders named bin, build and coverage, outside git", () => {
  it("analyses them away from the manifests only", async () => {
    files("package.json", "bin/cli.mjs", "coverage/sorter.js", "src/coverage/lcov.ts", "src/app.ts");
    files("src/App/App.csproj", "src/App/bin/Debug/Gen.cs", "src/App/build/Step.cs");

    expect(await analysed()).toEqual(["src/app.ts", "src/coverage/lcov.ts"]);
  });

  it("skips outputs away from the manifests, by what is in them", async () => {
    files("artifacts/bin/App/App.dll", "artifacts/bin/App/gen.js", "artifacts/bin/App/wwwroot/gen.js", "src/app.ts");

    expect(await analysed()).toEqual(["src/app.ts"]);
  });
});
