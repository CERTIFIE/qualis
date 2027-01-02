import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GemfileLock, ManifestScanner, Versions } from "../src/index.js";

const LOCK = `GIT
  remote: https://github.com/acme/widgets.git
  revision: 0123456789
  specs:
    widgets (1.0.0)
      rack (>= 2)

PATH
  remote: engines/shop
  specs:
    shop (0.1.0)

GEM
  remote: https://rubygems.org/
  specs:
    nokogiri (1.16.4)
      racc (~> 1.4)
    nokogiri (1.16.4-x86_64-linux)
      racc (~> 1.4)
    racc (1.8.0)
    rack (3.1.0.rc1)

GEM
  remote: https://user:secret@gems.example.com/private
  specs:
    billing (2.0.0)

PLATFORMS
  ruby
  x86_64-linux

DEPENDENCIES
  billing (~> 2.0)!
  nokogiri
  shop!

BUNDLED WITH
   2.5.10
`;

let root: string;

function write(file: string, content: string): void {
  const full = path.join(root, file);

  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content);
}

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "qualis-gems-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("GemfileLock", () => {
  it("reads the published gems, once for all their platforms, with their lines", () => {
    const gems = GemfileLock.parse(LOCK, "Gemfile.lock").map((p) => [p.name, p.version, p.line, p.direct, p.registry]);

    expect(gems).toEqual([
      ["nokogiri", "1.16.4", 16, true, undefined],
      ["racc", "1.8.0", 20, false, undefined],
      ["rack", "3.1.0.rc1", 21, false, undefined],
      ["billing", "2.0.0", 26, true, "gems.example.com"],
    ]);
  });

  it("treats the gems of a section with several sources as private when one of them is", () => {
    const text = "GEM\n  remote: https://rubygems.org/\n  remote: https://gems.example.com/\n  specs:\n    a (1.0)\n";

    expect(GemfileLock.parse(text, "Gemfile.lock")[0]?.registry).toBe("gems.example.com");
  });

  it("reads Windows line ends", () => {
    expect(GemfileLock.parse(LOCK.replaceAll("\n", "\r\n"), "Gemfile.lock")).toHaveLength(4);
  });
});

describe("the gems of a project", () => {
  it("come from every Gemfile.lock and gems.locked", async () => {
    write("Gemfile", 'gem "nokogiri"\n');
    write("Gemfile.lock", LOCK);
    write("tools/gems.locked", "GEM\n  remote: https://rubygems.org/\n  specs:\n    rake (13.2.1)\n");
    write("vendor/bundle/ruby/3.3.0/gems/x/Gemfile.lock", LOCK);

    const { manifests, notes } = await ManifestScanner.scan(root, []);

    expect(manifests.map((m) => [m.path, m.ecosystem, m.packages.length])).toEqual([
      ["Gemfile.lock", "RubyGems", 4],
      ["tools/gems.locked", "RubyGems", 1],
    ]);

    expect(notes).toEqual([]);
  });

  it("are not known without a lockfile, which is a warning", async () => {
    write("Gemfile", 'source "https://rubygems.org"\n\ngem "rails"\n');
    write("empty/Gemfile", 'source "https://rubygems.org"\n# gem "rails"\n');

    const { manifests, notes } = await ManifestScanner.scan(root, []);

    expect(manifests).toEqual([]);
    expect(notes.map((n) => [n.level, n.path])).toEqual([["warning", "Gemfile"]]);
    expect(notes[0]?.message).toContain("Gemfile.lock");
  });
});

describe("the versions of gems", () => {
  it("are ordered as RubyGems does, a version with letters before its release", () => {
    const sorted = ["7.1.0", "7.1.0.rc10", "7.1.0.beta1", "7.1.0.rc2", "7.0.8"].sort((a, b) => Versions.compare(a, b));

    expect(sorted).toEqual(["7.0.8", "7.1.0.beta1", "7.1.0.rc2", "7.1.0.rc10", "7.1.0"]);
    expect(Versions.inGithubRange("7.1.0.rc2", ">= 7.1.0.beta1, < 7.1.0")).toBe(true);
  });
});
