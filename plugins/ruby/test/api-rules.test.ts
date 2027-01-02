import { describe, expect, it } from "vitest";
import { linesOf } from "./helpers.js";

const controller = (name: string, lines: string[]) => [`class ${name} < ApplicationController`, ...lines, "end"];

const CASES: [id: string, reported: number[], code: string[]][] = [
  [
    "rails-unchecked-object-access",
    [3, 4],
    controller("OrdersController", [
      "  before_action :require_login",
      "  def show; render json: Order.find(params[:id]); end",
      "  def edit; @order = Order.find_by(id: params[:id]); end",
      "  def index; Order.find(1); Order.find_by(name: params[:name]); orders.find(params[:id]); end",
    ]),
  ],
  [
    "rails-unchecked-object-access",
    [],
    controller("OrdersController", [
      "  before_action :authenticate_user!",
      "  def show; order = Order.find(params[:id]); authorize order; end",
    ]),
  ],
  [
    "rails-unchecked-object-access",
    [],
    [
      ...controller("ProductsController", ["  def show; Product.find(params[:id]); end"]),
      "Order.find(params[:id])",
      "class Report; before_action :authenticate_user!; def a; Order.find(params[:id]); end; end",
    ],
  ],
  [
    "rails-unbounded-page-size",
    [1, 2, 3],
    [
      "Order.limit(params[:n].to_i)",
      "Order.page(1).per(params[:size])",
      "Order.paginate(page: 1, per_page: params[:size])",
      "Order.limit(10); Order.limit([params[:n].to_i, 50].min); Order.limit(params[:n].to_i.clamp(1, 50)); Order.limit(n)",
      "Order.paginate(page: params[:page]); limit(params[:n])",
    ],
  ],
  [
    "rails-login-without-limit",
    [3],
    controller("SessionsController", [
      "  def create",
      "    user.valid_password?(params[:password])",
      "    authenticate(params)",
      "  end",
    ]),
  ],
  ["rails-login-without-limit", [], ["class User; def check(p); account.authenticate(p); end; end"]],
  [
    "rails-change-on-get",
    [1, 2],
    [
      'get "a/delete" => "x", to: "a#destroy"',
      'match "a", to: "a#update", via: [:get, :post]',
      'match "a", to: "a#update", via: :post; get "a", to: "a#show"; post "a", to: "a#create"; get "a"; client.get("a", to: "a#create")',
    ],
  ],
  [
    "rails-unverified-webhook",
    [1],
    [
      ...controller("StripeWebhookController", ["  def create; end"]),
      ...controller("HooksController", ["  def create; verify!; end"]),
      ...controller("EmptyHooksController", []),
      ...controller("OrdersController", ["  def create; end"]),
    ],
  ],
  [
    "open-cors",
    [1, 2],
    [
      'headers["Access-Control-Allow-Origin"] = request.headers["Origin"]',
      'headers["Access-Control-Allow-Origin"] = request.origin',
      'headers["Access-Control-Allow-Origin"] = origin',
    ],
  ],
];

describe("rules about the functions of a server", () => {
  it.each(CASES)("%s reports the lines %j", async (id, reported, code) => {
    expect(await linesOf(id, code.join("\n"))).toEqual(reported);
  });
});
