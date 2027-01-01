import { spawnSync } from "node:child_process";
import { findExecutable } from "@qualis/plugin-api";
import { expect, describe, it } from "vitest";
import { COPS } from "../src/cop.js";
import { RULES } from "../src/rules.js";
import { Project } from "./fake-tool.js";

// With the real RuboCop, where it is installed: gem install rubocop rubocop-rails rubocop-performance

const rubocop = findExecutable("rubocop");
const version = rubocop === undefined ? undefined : spawnSync(rubocop, ["--version"], { encoding: "utf8" }).stdout;

describe.runIf(version?.startsWith("1."))("the installed RuboCop", () => {
  it("runs every cop, without the code of the project", async () => {
    const project = new Project({
      "config/application.rb": "module Shop\n  class Application < Rails::Application\n  end\nend\n",
      "app/models/order.rb":
        'class Order < ApplicationRecord\n  x = "é"; binding.irb\n  puts [1].map(&:abs).sum\nend\n',
      ".rubocop.yml": "require: ./evil.rb\n",
      ".rubocop": "--require ./evil.rb\n",
      "evil.rb": 'raise "the code of the project ran"\n',
    });

    await project.prepare(RULES.map((rule) => rule.id));

    const found = await project.issues("app/models/order.rb");

    expect(COPS.length).toBeGreaterThan(300);
    expect(project.logs).toEqual([]);

    expect(found.map((issue) => issue.ruleId)).toEqual(
      expect.arrayContaining(["rubocop:lint-debugger", "rubocop:rails-output", "rubocop:performance-sum"]),
    );

    expect(found.find((issue) => issue.ruleId === "rubocop:lint-debugger")?.range).toEqual({
      startLine: 2,
      startColumn: 12,
      endLine: 2,
      endColumn: 23,
    });
  }, 120_000);
});
