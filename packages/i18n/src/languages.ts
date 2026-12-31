import type { Language } from "./language.js";

/** Every language of Qualis. A new one is a line here and its dictionaries, named after its code. */
export class Languages {
  static readonly ENGLISH: Language = {
    code: "en",
    name: "English",
    direction: "ltr",
    numbers: "en-US",
    dates: "en-GB",
  };

  static readonly ALL: readonly Language[] = [
    Languages.ENGLISH,
    { code: "it", name: "Italiano", direction: "ltr", numbers: "it-IT", dates: "it-IT" },
    { code: "es", name: "Español", direction: "ltr", numbers: "es-ES", dates: "es-ES" },
    { code: "de", name: "Deutsch", direction: "ltr", numbers: "de-DE", dates: "de-DE" },
    { code: "hi", name: "हिन्दी", direction: "ltr", numbers: "hi-IN", dates: "hi-IN" },
    { code: "ru", name: "Русский", direction: "ltr", numbers: "ru-RU", dates: "ru-RU" },
    { code: "ja", name: "日本語", direction: "ltr", numbers: "ja-JP", dates: "ja-JP" },
    { code: "zh-Hans", name: "简体中文", direction: "ltr", numbers: "zh-CN", dates: "zh-CN" },
  ];

  /** The language with a code; undefined for any other text. */
  static byCode(code: string | null | undefined): Language | undefined {
    return Languages.ALL.find((language) => language.code === code);
  }

  /** The first language of an `Accept-Language` header, or of `navigator.languages`, that Qualis has; else English. */
  static preferred(accepted: string | null | undefined): Language {
    const tags = (accepted ?? "")
      .split(",")
      .map((entry) => {
        const [tag = "", ...parameters] = entry.trim().split(";");
        const quality = parameters.map((p) => p.trim()).find((p) => p.startsWith("q="));

        return { tag: tag.trim().toLowerCase(), quality: quality === undefined ? 1 : Number(quality.slice(2)) };
      })
      .filter(({ tag, quality }) => tag !== "" && quality > 0)
      .sort((a, b) => b.quality - a.quality);

    return (
      tags.map(({ tag }) => Languages.matching(tag)).find((language) => language !== undefined) ?? Languages.ENGLISH
    );
  }

  /** `it` for `it-ch`. Chinese only when it can be the simplified one: not Taiwan's, Hong Kong's or Macau's. */
  private static matching(tag: string): Language | undefined {
    const [base, ...rest] = tag.split("-");

    if (base === "zh" && !rest.includes("hans") && rest.some((part) => ["hant", "tw", "hk", "mo"].includes(part))) {
      return undefined;
    }

    return Languages.ALL.find(({ code }) => code.split("-")[0] === base);
  }
}
