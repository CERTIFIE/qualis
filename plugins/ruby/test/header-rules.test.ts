import { describe, expect, it } from "vitest";
import { linesOf } from "./helpers.js";

const CASES: [id: string, reported: number[], code: string[]][] = [
  [
    "weak-content-policy",
    [1, 2, 3, 4, 5],
    [
      "policy.script_src :self, :https",
      'policy.default_src "*"',
      "content_security_policy false, only: :index",
      "config.csp = SecureHeaders::OPT_OUT",
      'headers["Content-Security-Policy"] = "script-src \'unsafe-eval\'"',
      "policy.script_src :self, :strict_dynamic, value; script_src :https; policy.style_src :unsafe_inline",
      'headers["Content-Security-Policy"] = policy; config.other = "script-src *"; csp = "script-src *"',
    ],
  ],
  [
    "weak-content-policy",
    [],
    [
      "policy.script_src :self, :unsafe_inline",
      "config.content_security_policy_nonce_generator = ->(request) { request.session.id.to_s }",
    ],
  ],
  [
    "weak-transport-security",
    [1, 2, 3],
    [
      "config.ssl_options = { hsts: false }",
      "config.ssl_options = { hsts: { expires: 3_600 } }",
      'config.hsts = "max-age=60"',
      "config.ssl_options = { hsts: { expires: 2.years, subdomains: true } }; config.ssl_options = { redirect: false }",
      "config.ssl_options = { hsts: { expires: age } }; config.ssl_options = { hsts: { expires: age.days } }",
    ],
  ],
  [
    "open-framing",
    [1, 2, 3],
    [
      'response.headers.delete "X-Frame-Options"',
      'config.action_dispatch.default_headers = { "X-Frame-Options" => "ALLOWALL" }',
      'config.x_frame_options = "ALLOW-FROM https://a.example"',
      'params.delete "X-Frame-Options"; headers.delete name; config.x_frame_options = "DENY"',
    ],
  ],
  ["open-framing", [2], ['response.headers.delete "X-Frame-Options"', 'policy.frame_ancestors "*"']],
  [
    "cross-site-cookie",
    [1, 2],
    [
      "config.action_dispatch.cookies_same_site_protection = :none",
      'config.session_store :cookie_store, key: "_shop", same_site: "None"',
      "config.action_dispatch.cookies_same_site_protection = :lax; f(other: :none)",
    ],
  ],
  [
    "shared-private-page",
    [2, 3],
    [
      "def a",
      '  response.headers["Cache-Control"] = "public, max-age=60"',
      "  http_cache_forever(public: true) { render json: session[:cart] }",
      "  expires_in 1.hour, public: false",
      "end",
      "def b",
      "  expires_in 1.hour, public: true",
      "end",
      "expires_in 1.hour, public: true",
    ],
  ],
];

describe("rules about the headers of the answers", () => {
  it.each(CASES)("%s reports the lines %j", async (id, reported, code) => {
    expect(await linesOf(id, code.join("\n"))).toEqual(reported);
  });
});
