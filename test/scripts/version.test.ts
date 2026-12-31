import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FakeCheckout } from "./script-kit.js";

const SCRIPT = "scripts/release/version.mjs";

let checkout: FakeCheckout;

beforeEach(() => {
  checkout = new FakeCheckout("scripts/release");
  checkout.write("package.json", { name: "root", version: "0.1.0" });
  checkout.write("docs/package.json", { name: "docs", version: "0.1.0" });
  checkout.write("packages/core/package.json", { name: "@qualis/core", version: "0.1.0", private: false });
  checkout.write("packages/notes/README.md", "no manifest here");
  checkout.write("plugins/demo/package.json", { name: "@qualis/demo", version: "0.1.0" });
});

afterEach(() => checkout.remove());

/** What the script writes for GitHub Actions. */
function outputs(...args: string[]): string {
  checkout.run(SCRIPT, args, { GITHUB_OUTPUT: checkout.file("output") });

  return checkout.read("output");
}

describe("the version of a release", () => {
  it.each([
    ["v0.2.0", "0.2.0"],
    ["v10.20.30", "10.20.30"],
    ["v0.2.0-beta.1", "0.2.0-beta.1"],
    ["v1.0.0-rc-1.x", "1.0.0-rc-1.x"],
  ])("is the tag %s without its v", (tag, version) => {
    expect(checkout.run(SCRIPT, ["--tag", tag])).toEqual({ status: 0, stdout: `${version}\n`, stderr: "" });
  });

  it.each(["0.2.0", "v0.2", "v1.2.3.4", "v1.2.3-", "v1.2.3-a..b", "v1.2.3+build", "V1.2.3", "vlatest", ""])(
    "refuses the tag '%s'",
    (tag) => {
      const run = checkout.run(SCRIPT, ["--tag", tag, "--apply"], { GITHUB_OUTPUT: checkout.file("output") });

      expect(run.status).toBe(1);
      expect(run.stdout).toBe("");

      expect(run.stderr).toContain(
        `Error: Tag "${tag}" is not a release tag: use vMAJOR.MINOR.PATCH, or vMAJOR.MINOR.PATCH-beta.N for a prerelease.`,
      );

      expect(checkout.has("output")).toBe(false);
      expect(checkout.json("package.json")["version"]).toBe("0.1.0");
    },
  );

  it("is the one of the root package.json without a tag", () => {
    expect(checkout.run(SCRIPT).stdout).toBe("0.1.0\n");
  });

  it("must be MAJOR.MINOR.PATCH in package.json too", () => {
    checkout.write("package.json", { version: "1.0" });
    const run = checkout.run(SCRIPT);

    expect(run.status).toBe(1);
    expect(run.stderr).toContain('Error: package.json: version "1.0" is not MAJOR.MINOR.PATCH.');
  });
});

describe("the channel of a release", () => {
  it("is stable for a version, beta for a prerelease", () => {
    expect(outputs("--tag", "v0.2.0")).toBe("version=0.2.0\ntag=v0.2.0\nchannel=stable\nprerelease=false\n");
  });

  it("is beta for any prerelease", () => {
    expect(outputs("--tag", "v0.2.0-rc.1")).toBe(
      "version=0.2.0-rc.1\ntag=v0.2.0-rc.1\nchannel=beta\nprerelease=true\n",
    );
  });

  it("is added to what the step has already written", () => {
    checkout.write("output", "before=1\n");

    expect(outputs()).toBe("before=1\nversion=0.1.0\ntag=v0.1.0\nchannel=stable\nprerelease=false\n");
  });
});

describe("--apply", () => {
  it("writes the version in every package.json of the workspace", () => {
    const run = checkout.run(SCRIPT, ["--tag", "v0.2.0-beta.1", "--apply"]);

    expect(run).toEqual({
      status: 0,
      stdout: "0.2.0-beta.1\n",
      stderr: "Version 0.2.0-beta.1 written to 4 package.json files.\n",
    });

    for (const file of ["package.json", "docs/package.json", "plugins/demo/package.json"]) {
      expect(checkout.json(file)["version"]).toBe("0.2.0-beta.1");
    }

    expect(checkout.read("packages/core/package.json")).toBe(
      '{\n  "name": "@qualis/core",\n  "version": "0.2.0-beta.1",\n  "private": false\n}\n',
    );
  });

  it("is needed to write: a tag alone changes no file", () => {
    checkout.run(SCRIPT, ["--tag", "v0.2.0"]);

    expect(checkout.json("package.json")["version"]).toBe("0.1.0");
  });
});
