import { describe, expect, it } from "vitest";
import { Vocabulary } from "../lib/vocabulary";
import { english } from "./kit/i18n.tsx";

const { t, format } = english;

describe("numbers", () => {
  it("are written with separators, and as a dash when there is none", () => {
    expect([
      format.integer(1234567),
      format.integer(null),
      format.percent(12.345),
      format.percent(12.345, 2),
      format.percent(undefined),
    ]).toEqual(["1,234,567", "—", "12.3%", "12.35%", "—"]);

    expect(format.seconds(4200)).toBe("4.2 s");
  });

  it("agree with the noun they count", () => {
    expect([
      t("count.files", { count: 1 }),
      t("count.files", { count: 0 }),
      t("count.files", { count: 1234 }),
      t("count.classes", { count: 2 }),
    ]).toEqual(["1 file", "0 files", "1,234 files", "2 classes"]);
  });

  it("are hours and minutes for an effort", () => {
    expect([null, 0, 59, 60, 3007].map((minutes) => format.debt(minutes))).toEqual([
      "—",
      "0min",
      "59min",
      "1h",
      "50h 7min",
    ]);
  });
});

describe("dates", () => {
  it("are in UTC", () => {
    expect(format.date("2026-11-04T23:30:00+02:00")).toBe("4 Nov 2026, 21:30 UTC");
    expect(format.day("2026-11-04T23:30:00-02:00")).toBe("5 Nov");
  });

  it("are also told from now", () => {
    const now = Date.parse("2026-12-01T12:00:00Z");
    const ago = (minutes: number) => format.ago(new Date(now - minutes * 60_000).toISOString(), now);

    expect([-5, 0, 1, 59, 60, 1439, 1440, 2880].map(ago)).toEqual([
      "just now",
      "just now",
      "1 min ago",
      "59 min ago",
      "1 h ago",
      "24 h ago",
      "1 day ago",
      "2 days ago",
    ]);
  });
});

describe("fileMark", () => {
  it("is the language, or the first letters of an extension it does not know", () => {
    expect(["a.tsx", "b.mjs", "C.CS", "d.zig", "e.markdown", "f."].map(Vocabulary.fileMark)).toEqual([
      "TSX",
      "JS",
      "C#",
      "ZIG",
      "MAR",
      "•",
    ]);
  });
});
