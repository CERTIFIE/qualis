import { describe, expect, it } from "vitest";
import { UnsafeText } from "../src/unsafe-text.js";

const hasUnsafeCharacters = UnsafeText.hasUnsafeCharacters.bind(UnsafeText);
const isUnsafeCodePoint = UnsafeText.isUnsafeCodePoint.bind(UnsafeText);
const withoutUnsafeCharacters = UnsafeText.withoutUnsafeCharacters.bind(UnsafeText);

describe("unsafe characters", () => {
  it("are the controls and the bidirectional marks, tab and line feed only in one line", () => {
    expect([0x00, 0x1b, 0x0d, 0x7f, 0x9b, 0x200e, 0x202e, 0x2066].every((c) => isUnsafeCodePoint(c))).toBe(true);
    expect([0x41, 0x20, 0xe9, 0x2028].some((c) => isUnsafeCodePoint(c))).toBe(false);
    expect(isUnsafeCodePoint(0x0a)).toBe(false);
    expect(isUnsafeCodePoint(0x0a, true)).toBe(true);
    expect(isUnsafeCodePoint(0x09, true)).toBe(true);
  });

  it("are found in a text and removed from it", () => {
    expect(hasUnsafeCharacters("a\u001b[2Jb")).toBe(true);
    expect(hasUnsafeCharacters("plain\ttext\n")).toBe(false);
    expect(hasUnsafeCharacters("plain\ttext\n", true)).toBe(true);
    expect(withoutUnsafeCharacters("a\u001b[2Jb\u202ec\nd")).toBe("a[2Jbc\nd");
  });
});
