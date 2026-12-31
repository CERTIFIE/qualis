import { describe, expect, it } from "vitest";
import { GithubSource, SystemClock } from "../src/dependencies/sources/index.js";

const nextPage = GithubSource.nextPage.bind(GithubSource);
const realClock = new SystemClock();

const API = "https://api.github.com/advisories";

describe("nextPage", () => {
  it("follows the rel=next link of the API's own origin", () => {
    const link = `<${API}?page=1>; rel="prev", <${API}?page=3>; rel="next", <${API}?page=9>; rel="last"`;

    expect(nextPage(link, API)).toBe(`${API}?page=3`);
  });

  it("refuses a next page on another host, which would receive the token", () => {
    expect(nextPage('<https://evil.example/advisories?page=2>; rel="next"', API)).toBeNull();
  });

  it("returns null without a header or without a next page", () => {
    expect(nextPage(null, API)).toBeNull();
    expect(nextPage(`<${API}?page=1>; rel="prev"`, API)).toBeNull();
    expect(nextPage('garbage; rel="next"', API)).toBeNull();
  });

  it("is linear on a long malformed header", () => {
    const started = Date.now();

    expect(nextPage(`<${"<".repeat(100_000)}; rel="nex`, API)).toBeNull();
    expect(Date.now() - started).toBeLessThan(1000);
  });
});

describe("realClock", () => {
  it("tells the time and waits", async () => {
    const before = realClock.now();

    await realClock.sleep(1);
    expect(realClock.now()).toBeGreaterThanOrEqual(before);
  });
});
