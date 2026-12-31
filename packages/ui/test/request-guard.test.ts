import { describe, expect, it } from "vitest";
import { RequestGuard } from "../lib/request-guard";

const get = (host: string | null, extra: Partial<Parameters<typeof RequestGuard.check>[0]> = {}) => ({
  method: "GET",
  host,
  origin: null,
  secFetchSite: null,
  ...extra,
});

describe("hostAllowed (DNS rebinding)", () => {
  it("serves this computer and IP addresses", () => {
    for (const host of ["localhost:3000", "127.0.0.1:3917", "[::1]:3000", "192.168.1.20:3000", "LOCALHOST"]) {
      expect(RequestGuard.hostAllowed(host, undefined)).toBe(true);
    }
  });

  it("refuses other host names unless configured", () => {
    expect(RequestGuard.hostAllowed("attacker.example:3000", undefined)).toBe(false);
    expect(RequestGuard.hostAllowed("localhost.attacker.example", undefined)).toBe(false);
    expect(RequestGuard.hostAllowed(null, undefined)).toBe(false);
    expect(RequestGuard.hostAllowed("qualis.intra:3000", "qualis.intra, other")).toBe(true);
    expect(RequestGuard.hostAllowed("anything.example", "*")).toBe(true);
  });
});

describe("checkRequest", () => {
  it("refuses a rebound host name, even for reads", () => {
    expect(RequestGuard.check(get("attacker.example:3000"), undefined)?.status).toBe(403);
    expect(RequestGuard.check(get("127.0.0.1:3000"), undefined)).toBeNull();
  });

  it("refuses cross-site changes (CSRF with a text/plain POST)", () => {
    const post = (origin: string | null, secFetchSite: string | null = null) =>
      RequestGuard.check({ method: "POST", host: "127.0.0.1:3000", origin, secFetchSite }, undefined);

    expect(post("http://evil.example")?.status).toBe(403);
    expect(post("null")?.status).toBe(403);
    expect(post("http://127.0.0.1:4000")?.status).toBe(403);
    expect(post(null, "cross-site")?.status).toBe(403);
    expect(post("http://127.0.0.1:3000")).toBeNull();
    expect(post(null, "same-origin")).toBeNull();
    expect(post(null)).toBeNull(); // curl and scripts on this computer
  });
});
