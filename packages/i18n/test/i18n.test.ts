import { describe, expect, it } from "vitest";
import { DictionaryCheck, Languages, LocaleFormat, Translator, type Language } from "../src/index.js";

const language = (code: string): Language => {
  const found = Languages.byCode(code);

  if (!found) {
    throw new Error(`No language ${code}`);
  }

  return found;
};

describe("the languages", () => {
  it("are found by their code, each once", () => {
    expect(language("zh-Hans").name).toBe("简体中文");
    expect(Languages.byCode("xx")).toBeUndefined();
    expect(Languages.byCode(undefined)).toBeUndefined();
    expect(new Set(Languages.ALL.map(({ code }) => code)).size).toBe(Languages.ALL.length);
  });

  it.each([
    ["it-CH,it;q=0.9,en;q=0.8", "it"],
    ["fr, de;q=0.5, ru;q=0.7", "ru"],
    ["zh-CN", "zh-Hans"],
    ["zh", "zh-Hans"],
    ["zh-Hans-HK", "zh-Hans"],
    ["zh-TW, ja;q=0.5", "ja"],
    ["es;q=0", "en"],
    ["*", "en"],
    ["", "en"],
    [null, "en"],
  ])("prefers, for %s, %s", (accepted, code) => {
    expect(Languages.preferred(accepted).code).toBe(code);
  });
});

describe("a message", () => {
  const english = {
    list: {
      files: { one: "{count} file", other: "{count} files" },
      of: "{name} of <b>{folder}</b>, see <link>the page</link>",
    },
  };
  const en = new Translator(Languages.ENGLISH, english);

  it("takes the form of its count, written as the language does", () => {
    expect([1, 0, 1234].map((count) => en.text("list.files", { count }))).toEqual(["1 file", "0 files", "1,234 files"]);

    const ru = new Translator(language("ru"), {
      list: {
        ...english.list,
        files: { one: "{count} файл", few: "{count} файла", many: "{count} файлов", other: "" },
      },
    });

    expect([1, 3, 5, 21].map((count) => ru.text("list.files", { count }))).toEqual([
      "1 файл",
      "3 файла",
      "5 файлов",
      "21 файл",
    ]);

    const ja = new Translator(language("ja"), { list: { ...english.list, files: { other: "{count} ファイル" } } });

    expect(ja.text("list.files", { count: 1 })).toBe("1 ファイル");
  });

  it("gives its tags apart, and never reads one in a parameter", () => {
    expect(en.parts("list.of", { name: "<b>x</b>", folder: "src" })).toEqual([
      { tag: null, text: "<b>x</b> of " },
      { tag: "b", text: "src" },
      { tag: null, text: ", see " },
      { tag: "link", text: "the page" },
    ]);
  });

  it("is an error without its key or a parameter", () => {
    expect(() => en.text("list.of", { name: "x" })).toThrow('needs "folder"');

    expect(() => new Translator(Languages.ENGLISH, { ...english, list: {} } as typeof english).text("list.of")).toThrow(
      'No message "list.of"',
    );
  });
});

describe("numbers and dates", () => {
  const all = (write: (format: LocaleFormat) => string) =>
    ["en", "it", "ru"].map((code) => write(new LocaleFormat(language(code))).replaceAll(/\s/g, " "));

  it("are those of the language", () => {
    expect(all((f) => f.number(1234567))).toEqual(["1,234,567", "1.234.567", "1 234 567"]);
    expect(all((f) => f.decimal(2, 2))).toEqual(["2.00", "2,00", "2,00"]);
    expect(all((f) => f.percent(72.46))).toEqual(["72.5%", "72,5%", "72,5 %"]);
    expect(all((f) => f.plainPercent(82.5))).toEqual(["82.5%", "82,5%", "82,5 %"]);
    expect(new LocaleFormat(language("ru")).percentParts(9)).toEqual({ number: "9,0", sign: "\u00a0%" });
    expect(all((f) => f.day("2026-12-30T23:30:00Z"))).toEqual(["30 Dec", "30 dic", "30 дек."]);
    expect(new LocaleFormat(Languages.ENGLISH).dateTime("2026-12-30T08:05:00Z")).toBe("30 Dec 2026, 08:05");
  });
});

describe("the check of a dictionary", () => {
  const english = { a: { x: "<b>{name}</b>", n: { one: "{count} file", other: "{count} files" }, y: "yes" } };
  const problems = (translated: Parameters<typeof DictionaryCheck.problems>[1], code = "ru") =>
    DictionaryCheck.problems(english, translated, language(code));

  it("accepts the same keys, parameters and tags, in any order", () => {
    const forms = { one: "{count} файл", few: "{count} файла", many: "{count} файлов", other: "{count} файла" };

    expect(problems({ a: { x: "<b>{name}</b>!", n: forms, y: "да" } })).toEqual([]);

    expect(
      problems({ a: { x: "<b>{name}</b>", n: { one: "un file", other: "{count} file" }, y: "sì" } }, "it"),
    ).toEqual([]);
  });

  it("says what is missing or different", () => {
    expect(problems({ a: { x: "{nome}", n: { one: "{count}", other: "{count}" }, z: "" } })).toEqual([
      "a.y: missing",
      "a.x: other parameters or tags than in English, or no text (other)",
      'a.n: no form for "few"',
      'a.n: no form for "many"',
      "a.z: not in English",
    ]);

    expect(problems({ a: { x: "<b>{name}</b>", n: "{count}", y: " " } })).toEqual([
      "a.n: plural in one language only",
      "a.y: other parameters or tags than in English, or no text (other)",
    ]);
  });
});
