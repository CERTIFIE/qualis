import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { RubyProject } from "../src/ruby-project.js";

/** A project with these files; those of Ruby are the analysed ones. */
function project(contents: Record<string, string>): { folder: string; ruby: RubyProject } {
  const folder = mkdtempSync(path.join(tmpdir(), "qualis-ruby-project-"));

  for (const [file, content] of Object.entries(contents)) {
    mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
    writeFileSync(path.join(folder, file), content);
  }

  const files = Object.keys(contents)
    .filter((file) => file.endsWith(".rb"))
    .map((file) => ({ path: file, absolutePath: path.join(folder, file), language: "ruby" }));

  return { folder, ruby: new RubyProject(folder, files) };
}

describe("the version of Ruby", () => {
  it.each([
    [".ruby-version", "3.3.6\n", "3.3"],
    [".ruby-version", "ruby-3.1\n", "3.1"],
    [".ruby-version", "jruby-9.4\n", "3.4"],
    [".tool-versions", "nodejs 22.1.0\nruby 3.2.2\n", "3.2"],
    ["Gemfile.lock", "RUBY VERSION\n   ruby 3.0.4p208\n", "3"],
    ["gems.locked", "RUBY VERSION\n  ruby 2.7.1p0\n", "2.7"],
    ["shop.gemspec", 'spec.required_ruby_version = ">= 3.1"\n', "3.1"],
    ["shop.gemspec", 'spec.required_ruby_version = Gem::Requirement.new(">= 2.3.0")\n', "2.7"],
    ["README.md", "ruby 3.0\n", "3.4"],
  ])("is read from %s", (file, content, version) => {
    expect(String(project({ [file]: content }).ruby.rubyVersion())).toBe(version);
  });

  it("is the one of the application before the one of the project", () => {
    const files = { "api/config/application.rb": "", "api/.ruby-version": "3.3.0", ".ruby-version": "3.1.0" };

    expect(String(project(files).ruby.rubyVersion())).toBe("3.3");
  });

  it("is the newest known one for a folder that is not there", () => {
    expect(String(new RubyProject("/no/such/folder", []).rubyVersion())).toBe("3.4");
  });
});

describe("the applications", () => {
  it("are the folders with config/application.rb", () => {
    const { ruby } = project({ "api/config/application.rb": "", "tools/a.rb": "" });

    expect(ruby.usesRails).toBe(true);
    expect(ruby.isOfRails("api/app/models/a.rb")).toBe(true);
    expect(ruby.isOfRails("tools/a.rb")).toBe(false);
    expect(project({ "a.rb": "" }).ruby.usesRails).toBe(false);
  });

  it.each(["test/dummy/", "spec/test_app/", "engines/blog/spec/dummy/"])(
    "are a whole gem for the one of %s",
    (dummy) => {
      const { ruby } = project({ [`${dummy}config/application.rb`]: "" });
      const gem = dummy.replace(/(?:test|spec)\/.*/, "");

      expect(ruby.isOfRails(`${gem}app/models/a.rb`)).toBe(true);
      expect(ruby.isOfRails("other/a.rb")).toBe(gem === "");
    },
  );
});

it.skipIf(process.platform === "win32")("does not follow a link, which could lead out of the project", () => {
  const { folder, ruby } = project({ "a.rb": "" });

  symlinkSync("/etc/hostname", path.join(folder, "Gemfile.lock"));

  expect(ruby.read("Gemfile.lock")).toBeUndefined();
  expect(ruby.read("a.rb")).toBe("");
});
