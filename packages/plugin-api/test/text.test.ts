import { describe, expect, it } from "vitest";
import { LineIndex, stripBom } from "../src/index.js";

describe("LineIndex", () => {
  it("counts lines with every terminator, a final one not starting a line", () => {
    expect(new LineIndex("").lineCount).toBe(0);
    expect(new LineIndex("a").lineCount).toBe(1);
    expect(new LineIndex("a\n").lineCount).toBe(1);
    expect(new LineIndex("a\r\nb\rc\nd").lineCount).toBe(4);
  });

  it("gives 1-based lines and columns of offsets, in UTF-16 code units", () => {
    const index = new LineIndex("ab\r\ncé😀d\nx");

    expect(index.position(0)).toEqual({ line: 1, column: 1 });
    expect(index.position(4)).toEqual({ line: 2, column: 1 });
    expect(index.position(8)).toEqual({ line: 2, column: 5 });
    expect(index.lineOf(10)).toBe(3);
  });

  it("gives ranges with an exclusive end, never before their start", () => {
    const index = new LineIndex("abc\ndef");

    expect(index.range(1, 6)).toEqual({ startLine: 1, startColumn: 2, endLine: 2, endColumn: 3 });
    expect(index.range(5, 2)).toEqual({ startLine: 2, startColumn: 2, endLine: 2, endColumn: 2 });
  });

  it("gives the text of a line without its terminator, and nothing past the end", () => {
    const index = new LineIndex("one\r\ntwo\rthree\n");

    expect([1, 2, 3].map((n) => index.lineText(n))).toEqual(["one", "two", "three"]);
    expect(index.lineText(9)).toBe("");
    expect([1, 2, 3, 9].map((n) => index.startOf(n))).toEqual([0, 5, 9, 15]);
  });
});

describe("stripBom", () => {
  it("removes a leading byte order mark only", () => {
    expect(stripBom("﻿a﻿")).toBe("a﻿");
    expect(stripBom("a")).toBe("a");
  });
});
