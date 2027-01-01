import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import createPlugin from "../src/index.js";
import { RailsProjects } from "../src/rails-projects.js";
import { everyRule } from "./helpers.js";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "qualis-ruby-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function write(file: string, text: string): void {
  mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  writeFileSync(path.join(dir, file), text);
}

const isRails = (file: string, setting?: boolean) => new RailsProjects(dir, setting).includes(file);

describe("which files belong to a Rails project", () => {
  it.each([
    ["Gemfile", 'source "https://rubygems.org"\ngem "rails", "~> 8.1"\n', true],
    ["Gemfile", "gem('rails')\n", true],
    ["Gemfile", '# gem "rails"\ngem "sinatra"\n', false],
    ["Gemfile", 'gem "rails-html-sanitizer"\n', false],
    ["Gemfile.lock", "GEM\n  specs:\n    rails (8.1.4)\n", true],
    ["Gemfile.lock", "GEM\n  specs:\n    sinatra (4.0)\n      rails (>= 7)\n", false],
    ["shop.gemspec", 'Gem::Specification.new { |s| s.add_dependency "railties", ">= 7" }\n', true],
  ])("%s with %j", (manifest, text, expected) => {
    write(manifest, text);

    expect(isRails("app/models/user.rb")).toBe(expected);
    expect(isRails("user.rb")).toBe(expected);
  });

  it("looks at every folder above the file", () => {
    write("Gemfile", 'gem "rake"\n');
    write("web/Gemfile", 'gem "rails"\n');
    write("web/engines/blog/blog.gemspec", "Gem::Specification.new\n");

    expect(isRails("worker/job.rb")).toBe(false);
    expect(isRails("web/app/user.rb")).toBe(true);
    expect(isRails("web/engines/blog/app/post.rb")).toBe(true);
  });

  it("applies the rules when no manifest says what the code is for", () => {
    expect(isRails("lib/a.rb")).toBe(true);
  });

  it("does not follow a link", () => {
    write("outside", 'gem "rails"\n');
    mkdirSync(path.join(dir, "project"));
    symlinkSync(path.join(dir, "outside"), path.join(dir, "project/Gemfile"));
    writeFileSync(path.join(dir, "project/gems.rb"), 'gem "rake"\n');

    expect(new RailsProjects(path.join(dir, "project")).includes("a.rb")).toBe(false);
  });

  it("lets the option decide", () => {
    write("Gemfile", 'gem "rails"\n');

    expect(isRails("a.rb", false)).toBe(false);
    expect(isRails("a.rb", true)).toBe(true);
  });
});

describe("the plugin in a project", () => {
  const analyze = async (options: Record<string, unknown>) => {
    const plugin = await createPlugin();
    const file = { path: "a.rb", absolutePath: path.join(dir, "a.rb"), language: "ruby" };
    const rules = everyRule(plugin);

    await plugin.prepare?.({ baseDir: dir, files: [file], options, rules, log: { log: () => undefined } });
    const { issues } = await plugin.analyzeFile({ file, content: "eval(a)\nredirect_to params[:url]\n", rules });

    await plugin.dispose?.();

    return issues.map((i) => i.ruleId);
  };

  it("runs the Rails rules only where Rails is", async () => {
    write("Gemfile", 'gem "sinatra"\n');

    expect(await analyze({})).toEqual(["ruby:no-eval"]);
    expect(await analyze({ rails: true })).toEqual(["ruby:no-eval", "ruby:rails-no-open-redirect"]);
  });

  it("refuses an option it does not understand", async () => {
    await expect(analyze({ rails: "yes" })).rejects.toThrow('The option "rails" must be true or false.');
  });
});
