import { readdirSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { archiveCommand, archiveDocs } from "../../scripts/release/archives.mjs";
import { packPackages } from "../../scripts/release/npm-packages.mjs";
import { Publisher } from "../../scripts/release/publisher.mjs";
import { ReleaseFolder } from "../../scripts/release/release-folder.mjs";
import {
  actionsOutputs,
  applyVersion,
  versionOfCheckout,
  versionOfTag,
} from "../../scripts/release/release-version.mjs";
import { packUi } from "../../scripts/release/ui-package.mjs";
import { createReleaseCheckout } from "./release-kit.js";
import { type FakeCheckout, NO_SHELL } from "./script-kit.js";

let checkout: FakeCheckout;

beforeEach(() => {
  checkout = createReleaseCheckout();
  vi.stubEnv("PATH", `${checkout.bin}:/usr/bin:/bin`);
  vi.stubEnv("DEPLOYED", checkout.file("deployed"));
  vi.spyOn(console, "log").mockReturnValue();
  vi.spyOn(console, "warn").mockReturnValue();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  checkout.remove();
});

describe("release-version", () => {
  it("reads the version of a tag and of the checkout, and refuses the others", () => {
    expect(versionOfTag("v1.2.3-beta.4")).toBe("1.2.3-beta.4");
    expect(versionOfCheckout(checkout.root)).toBe("1.2.3");
    expect(() => versionOfTag("1.2.3")).toThrow('Tag "1.2.3" is not a release tag');
    checkout.write("package.json", { version: "next" });
    expect(() => versionOfCheckout(checkout.root)).toThrow('version "next" is not MAJOR.MINOR.PATCH');
  });

  it("chooses the channel by the version", () => {
    expect(actionsOutputs("1.2.3")).toContain("channel=stable\nprerelease=false\n");
    expect(actionsOutputs("1.2.3-beta.4")).toContain("channel=beta\nprerelease=true\n");
  });

  it("writes the version in the packages, the plugins, the documentation and the root", () => {
    checkout.write("docs/package.json", { name: "docs" });

    expect(applyVersion(checkout.root, "2.0.0")).toBe(6);
    expect(checkout.json("plugins/demo/package.json")["version"]).toBe("2.0.0");
  });
});

describe("Publisher", () => {
  it("names packages after the owner, in lower case", () => {
    const publisher = new Publisher("Acme/Qualis");

    expect(publisher.scopedName("@qualis/core")).toBe("@acme/qualis-core");
    expect(publisher.scopedName("qualis")).toBe("@acme/qualis");
    expect(publisher.uiImage).toBe("ghcr.io/acme/qualis-ui");
  });

  it("needs the owner and the name of the repository", () => {
    expect(() => new Publisher("qualis")).toThrow('Repository "qualis" is not <owner>/<name>.');
  });
});

describe.skipIf(NO_SHELL)("the release folder", () => {
  it("receives the packages, the web UI, the archives and their checksums", () => {
    const publisher = new Publisher("Acme/Qualis");
    const release = new ReleaseFolder(checkout.root);

    packPackages(release, publisher);
    packUi(release, publisher);
    archiveCommand(release, publisher);
    archiveDocs(release);
    release.close();

    expect(readdirSync(path.join(checkout.root, "release/assets"))).toHaveLength(8);
    expect(checkout.read("release/assets/SHA256SUMS.txt").trimEnd().split("\n")).toHaveLength(7);
  });

  it("reads the list of a package with thousands of files", () => {
    const release = new ReleaseFolder(checkout.root);

    checkout.command("npm", `head -c 2000000 /dev/zero | tr '\\0' ' '; echo '[{"filename":"big.tgz"}]'`);
    expect(release.npmPack(checkout.root, release.npm)).toBe("big.tgz");
  });

  it("says which package a command did not make", () => {
    const release = new ReleaseFolder(checkout.root);

    checkout.command("npm", "echo '[]'");
    expect(() => release.packScoped(checkout.root)).toThrow(`npm pack made no package of ${checkout.root}.`);
    checkout.command("pnpm", "exit 0");
    expect(() => packPackages(release, new Publisher("a/b"))).toThrow("pnpm pack made no package of packages/cli.");
  });

  it("needs the web UI and the documentation to be built", () => {
    const release = new ReleaseFolder(checkout.root);
    const publisher = new Publisher("a/b");

    checkout.delete("docs/site");
    expect(() => packUi(release, publisher)).toThrow("docs/site/data is missing");
    checkout.delete("packages/ui/.next");
    expect(() => packUi(release, publisher)).toThrow("packages/ui is not built");
    archiveDocs(release);
    expect(console.warn).toHaveBeenCalledWith("docs/site not built: the documentation archive is skipped.");
  });
});
