import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeRuboCop, Project, runs } from "./fake-tool.js";

const LOOP = "rubocop:lint-loop";
const OUTPUT = "rubocop:rails-output";
const SUM = "rubocop:performance-sum";
const APPLICATION = "module Shop\n  class Application < Rails::Application\n  end\nend\n";

const offense = (cop: string, message: string, at: readonly [number, number, number, number]) => ({
  cop_name: cop,
  message,
  location: { start_line: at[0], start_column: at[1], last_line: at[2], last_column: at[3] },
});

/** A RuboCop that finds these offenses in these files. */
const finding = (files: { path: string; offenses: object[] }[]) => fakeRuboCop(`report(${JSON.stringify(files)})`);

afterEach(() => vi.unstubAllEnvs());

describe.skipIf(process.platform === "win32")("the rules on what RuboCop finds", () => {
  it("become issues, with the columns of Qualis", async () => {
    const project = new Project({ "a.rb": 'x = "é😀"; loop\n\n' });

    finding([
      {
        path: path.join(project.folder, "a.rb"),
        offenses: [
          offense("Lint/Loop", `See ${project.folder}/b.rb:1`, [1, 10, 1, 13]),
          offense("Lint/Loop", "Empty", [2, 1, 2, 0]),
          offense("Lint/Loop", "Past the end", [9, 1, 9, 1]),
          offense("Lint/Syntax", "unexpected end", [1, 1, 1, 1]),
        ],
      },
    ]);

    await project.prepare([LOOP]);

    expect(await project.issues("a.rb")).toEqual([
      { ruleId: LOOP, message: "See b.rb:1", range: { startLine: 1, startColumn: 11, endLine: 1, endColumn: 15 } },
      { ruleId: LOOP, message: "Empty", range: { startLine: 2, startColumn: 1, endLine: 2, endColumn: 2 } },
      { ruleId: LOOP, message: "Past the end", range: { startLine: 2, startColumn: 1, endLine: 2, endColumn: 2 } },
    ]);

    await project.plugin.dispose?.();
    expect(await project.issues("a.rb")).toEqual([]);
  });

  it("are for Rails only in the files of an application", async () => {
    const files = { "shop/config/application.rb": APPLICATION, "shop/a.rb": "puts 1\n", "tools/b.rb": "puts 1\n" };
    const project = new Project(files);

    finding(
      ["shop/a.rb", "tools/b.rb"].map((file) => ({
        path: path.join(project.folder, file),
        offenses: [offense("Rails/Output", "Do not write", [1, 1, 1, 4])],
      })),
    );

    await project.prepare([OUTPUT]);

    expect(await project.issues("shop/a.rb")).toHaveLength(1);
    expect(await project.issues("tools/b.rb")).toEqual([]);
  });
});

describe.skipIf(process.platform === "win32")("the run of RuboCop", () => {
  it("has its own folder, configuration and environment", async () => {
    const project = new Project({ "it's/a.rb": "x\n", ".rubocop.yml": "require: ./evil.rb\n" });

    finding([]);
    vi.stubEnv("RUBYOPT", "-rbundler/setup");
    vi.stubEnv("BUNDLE_GEMFILE", "Gemfile");
    vi.stubEnv("RUBOCOP_OPTS", "--require ./evil.rb");
    await project.prepare([LOOP, SUM]);

    const [run] = runs();

    expect(run?.options).toContain(`'${project.folder}/it'\\''s/a.rb'\n`);
    expect(run?.options).toContain("'--config'\n'config.json'\n");

    expect(run?.config).toEqual({
      plugins: ["rubocop-performance"],
      AllCops: { DisabledByDefault: true, SuggestExtensions: false, TargetRubyVersion: 3.4 },
      "Lint/Loop": { Enabled: true },
      "Performance/Sum": { Enabled: true },
    });

    expect(run?.env).not.toEqual(expect.arrayContaining([expect.stringMatching(/^(?:RUBYOPT|BUNDLE_|RUBOCOP_)/)]));
  });

  it("gets the lock file and the schema of the application, and its files for each cop", async () => {
    const lock = "GEM\n  specs:\n    railties (8.1.0)\n\nRUBY VERSION\n   ruby 3.2.1p31\n";
    const schema = "ActiveRecord::Schema[8.1].define { }\n";
    const files = { "api/config/application.rb": APPLICATION, "api/Gemfile.lock": lock, "api/db/schema.rb": schema };

    finding([]);
    await new Project(files).prepare([OUTPUT]);

    const [run] = runs();

    expect(run?.files).toEqual({ "Gemfile.lock": lock, "db/schema.rb": schema });

    expect(run?.config).toMatchObject({
      AllCops: { TargetRubyVersion: 3.2 },
      "Rails/Output": { Enabled: true, Include: expect.arrayContaining(["**/app/**/*.rb"]) as string[] },
    });
  });

  it("does not happen without a rule to check: those for Rails need an application", async () => {
    const project = new Project({ "a.rb": "puts 1\n" });

    finding([]);
    await project.prepare([OUTPUT]);
    await project.prepare([]);

    expect(runs()).toEqual([]);
    expect(await project.issues("a.rb")).toEqual([]);
  });
});

describe.skipIf(process.platform === "win32")("what the installed RuboCop does not have", () => {
  it("is left out: an extension, with a warning, and a newer version of Ruby", async () => {
    const project = new Project({ "a.rb": "x\n", ".ruby-version": "4.9.1\n" });

    fakeRuboCop(`
      if (config.plugins.length > 0) fail("cannot load such file -- rubocop-performance");
      if (config.AllCops.TargetRubyVersion > 4) fail("Error: RuboCop found unknown Ruby version 4.9");
      report([]);
    `);

    await project.prepare([LOOP, SUM]);

    expect(runs().map((run) => run.config["AllCops"])).toMatchObject([
      { TargetRubyVersion: 4.9 },
      { TargetRubyVersion: 4.9 },
      { TargetRubyVersion: 3.4 },
    ]);

    expect(project.logs).toEqual([
      ["warning", "rubocop-performance is not installed: its rules are skipped (gem install rubocop-performance)"],
    ]);
  });

  it.each([
    ["an error", 'fail("Error: broken\\n  at line 1")', "RuboCop failed: Error: broken   at line 1"],
    ["an old version", 'report([], "1.71.2")', "RuboCop 1.72 or later is needed, and 1.71.2 is installed"],
    ["a version of the past", 'report([], "0.93.0")', "RuboCop 1.72 or later is needed, and 0.93.0 is installed"],
  ])("stops the pack for %s", async (_name, code, message) => {
    fakeRuboCop(code);

    await expect(new Project({ "a.rb": "x\n" }).prepare([LOOP])).rejects.toThrow(message);
  });

  it("does not leave its folder behind, and takes the option for the time", async () => {
    fakeRuboCop("fs.writeFileSync(process.env.PATH + '/folder', process.cwd()); setTimeout(() => undefined, 60000)");

    const project = new Project({ "a.rb": "x\n" });

    await expect(project.prepare([LOOP], { timeoutMinutes: 0.01 })).rejects.toThrow("did not finish in 0.01 minutes");

    expect(existsSync(readFileSync(path.join(process.env["PATH"] ?? "", "folder"), "utf8"))).toBe(false);
  });
});
