import { describe, expect, it } from "vitest";
import { Strings } from "../src/strings.js";

const trimChar = Strings.trimChar.bind(Strings);

describe("trimChar", () => {
  it("removes the runs of a character at both ends", () => {
    expect(trimChar("--a-b--", "-")).toBe("a-b");
  });

  it("removes them at one end only when asked", () => {
    expect(trimChar("//a//", "/", { start: false })).toBe("//a");
    expect(trimChar("//a//", "/", { end: false })).toBe("a//");
  });

  it("returns an empty string for a value made only of the character", () => {
    expect(trimChar("----", "-")).toBe("");
  });

  it("is linear on long runs", () => {
    const value = `${"/".repeat(100_000)}a${"/".repeat(100_000)}`;

    expect(trimChar(value, "/")).toBe("a");
  });
});
