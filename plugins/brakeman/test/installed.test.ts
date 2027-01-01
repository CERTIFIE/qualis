import { spawnSync } from "node:child_process";
import { findExecutable } from "@qualis/plugin-api";
import { describe, expect, it } from "vitest";
import { analyse, APPLICATION } from "./project.js";

// With the real Brakeman, where it is installed: gem install brakeman

const brakeman = findExecutable("brakeman");
const version = brakeman === undefined ? undefined : spawnSync(brakeman, ["--version"], { encoding: "utf8" }).stdout;

describe.runIf(version?.startsWith("brakeman"))("the installed Brakeman", () => {
  it("finds the data of the request in the SQL, without the settings of the project", async () => {
    const { issues } = await analyse({
      "config/application.rb": APPLICATION,
      "config/brakeman.yml": "---\n:skip_checks:\n- CheckSQL\n",
      "app/controllers/orders_controller.rb":
        'class OrdersController < ActionController::Base\n  def index\n    Order.where("a = #{params[:a]}")\n  end\nend\n',
      "app/models/order.rb": "class Order < ActiveRecord::Base\nend\n",
    });

    expect(issues["app/controllers/orders_controller.rb"]?.map((issue) => issue.ruleId)).toContain(
      "brakeman:sql-injection",
    );
  }, 120_000);
});
