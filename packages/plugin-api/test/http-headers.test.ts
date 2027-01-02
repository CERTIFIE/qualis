import { describe, expect, it } from "vitest";
import { HttpHeaders } from "../src/index.js";

const broken = (name: string, value: string) => Object.keys(HttpHeaders.written(name, value));

describe("HttpHeaders", () => {
  it.each([
    ["default-src 'self'; script-src 'self' 'unsafe-inline'", ["weak-content-policy"]],
    ["script-src 'self' 'unsafe-eval'", ["weak-content-policy"]],
    ["default-src *", ["weak-content-policy"]],
    ["script-src https:", ["weak-content-policy"]],
    ["script-src 'self'; script-src *", []],
    ["script-src 'nonce-abc' 'unsafe-inline'", []],
    ["script-src 'strict-dynamic' 'nonce-abc' https: 'unsafe-inline'", []],
    ["default-src *; script-src 'self'", []],
    ["style-src 'unsafe-inline'; default-src 'self'", []],
    ["frame-ancestors 'self' https://a.example", []],
    ["frame-ancestors *", ["open-framing"]],
    ["script-src *; frame-ancestors https:", ["weak-content-policy", "open-framing"]],
  ])("reads the policy %s", (policy, rules) => {
    expect(broken("Content-Security-Policy", policy)).toEqual(rules);
  });

  it.each([
    ["Strict-Transport-Security", "max-age=3600", ["weak-transport-security"]],
    ["Strict-Transport-Security", "max-age=0", ["weak-transport-security"]],
    ["Strict-Transport-Security", "includeSubDomains", ["weak-transport-security"]],
    ["strict-transport-security", "max-age=31536000; includeSubDomains", []],
    ["X-Frame-Options", "ALLOWALL", ["open-framing"]],
    ["X-Frame-Options", "ALLOW-FROM https://a.example", ["open-framing"]],
    ["X-Frame-Options", "sameorigin", []],
    ["X-Content-Type-Options", "none", ["content-type-guessing"]],
    ["X-Content-Type-Options", "nosniff", []],
    ["Referrer-Policy", "unsafe-url", ["leaky-referrer"]],
    ["Referrer-Policy", "no-referrer, strict-origin-when-cross-origin", []],
    ["X-XSS-Protection", "1; mode=block", ["old-xss-filter"]],
    ["X-XSS-Protection", "0", []],
    ["X-Powered-By", "Express", ["server-disclosure"]],
    ["X-Powered-By", "", []],
    ["Server", "nginx/1.25", ["server-disclosure"]],
    ["Server", "web", []],
    ["X-Other", "1", []],
    ["constructor", "1", []],
  ])("reads %s: %s", (name, value, rules) => {
    expect(broken(name, value)).toEqual(rules);
  });

  it("says what is lost without a header", () => {
    expect(Object.keys(HttpHeaders.removed("X-Frame-Options"))).toEqual(["open-framing"]);
    expect(HttpHeaders.removed("X-Powered-By")).toEqual({});
    expect(HttpHeaders.removed("toString")).toEqual({});
  });

  it("tells when a proxy can share an answer", () => {
    expect(["public, max-age=60", "s-maxage=60"].map((v) => HttpHeaders.isShared(v))).toEqual([true, true]);

    expect(["private", "max-age=60", "public, no-store", "s-maxage=0"].map((v) => HttpHeaders.isShared(v))).toEqual(
      Array(4).fill(false),
    );
  });
});
