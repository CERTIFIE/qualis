import { describe, expect, it } from "vitest";
import { ProjectFacts } from "../src/project.js";

const ORDERS = "class OrdersController < ApplicationController\nend";

describe("what the rules know of the project", () => {
  it.each([
    ["the base asks for nothing", "class ApplicationController < ActionController::Base\nend", true],
    [
      "the base asks for a user",
      "class ApplicationController < ActionController::Base\n  include Authentication\nend",
      false,
    ],
    ["the base comes from a gem", "class ApplicationController < Engine::BaseController\nend", false],
    ["the base is not in the project", "", false],
    ["two controllers extend each other", "class ApplicationController < OrdersController\nend", false],
  ])("follows the controllers: %s", (_, base, expected) => {
    expect(new ProjectFacts([ORDERS, base]).isOpen("OrdersController")).toBe(expected);
  });

  it("knows the routes that ask for a user", () => {
    const base = "class ApplicationController < ActionController::Base\nend";
    const routes = "Rails.application.routes.draw do\n  authenticate :user do\n    resources :orders\n  end\nend";

    expect(new ProjectFacts([ORDERS, base, routes]).isOpen("Admin::OrdersController")).toBe(false);
  });

  it("ignores the files it cannot read", () => {
    expect(ProjectFacts.of([{ absolutePath: "/nowhere/a.rb" }]).isOpen("OrdersController")).toBe(false);
  });
});
