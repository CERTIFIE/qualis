import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DictionaryCheck, Languages, type Dictionary } from "@qualis/i18n";
import { describe, expect, it } from "vitest";
import { Edition, type PagesKey } from "../build/edition.ts";
import { GuideFile } from "../build/guide-file.ts";
import { plugins } from "../build/plugins.ts";
import { RuleTranslations } from "../lib/rule-translations.ts";
import type { RuleTexts } from "../types/rule-texts.ts";
import { FirstVisit } from "../website/lib/first-visit.ts";
import { TranslationCheck } from "./translation-check.ts";

const DOCS = path.resolve(import.meta.dirname, "..");
const TRANSLATED = Languages.ALL.filter(({ code }) => code !== Languages.ENGLISH.code);
const read = (file: string) => readFileSync(path.join(DOCS, file), "utf8");
const dictionary = (language: string, name: string) =>
  JSON.parse(read(`dictionaries/${language}/${name}.json`)) as Dictionary;
const markdown = (folder: string) =>
  existsSync(path.join(DOCS, folder)) ? readdirSync(path.join(DOCS, folder)).filter((f) => f.endsWith(".md")) : [];

const RULE: RuleTexts = {
  id: "a:one",
  name: "One",
  description: "Use `x`.",
  rationale: "Because.",
  params: [{ name: "max", description: "Limit." }],
};

describe.each(TRANSLATED)("the documentation in $name", (language) => {
  it.each(["interface", "pages"])("has every text of %s.json", (name) => {
    expect(DictionaryCheck.problems(dictionary("en", name), dictionary(language.code, name), language)).toEqual([]);
  });

  it("has guides with the sections, the code and the links of the English ones", () => {
    const folder = `content/${language.code}`;
    const problems = markdown(folder).flatMap((file) =>
      TranslationCheck.guide(
        new GuideFile(read(`content/${file}`)).body,
        new GuideFile(read(`${folder}/${file}`)).body,
      ).map((problem) => `${file}: ${problem}`),
    );

    expect(problems).toEqual([]);
  });

  it("has the code and the parameters of every rule it translates", () => {
    const { translations } = new Edition(language);
    const rules = new Map<string, RuleTexts>(Edition.ENGLISH.rules.map((rule) => [rule.id, rule]));
    const problems = Object.entries(translations).flatMap(([id, translation]) => {
      const rule = rules.get(id);

      // One of an earlier English text is not shown: the build says so.
      if (rule && translation.source !== RuleTranslations.fingerprint(rule)) {
        return [];
      }

      return (rule ? TranslationCheck.rule(rule, translation) : ["not a rule"]).map((problem) => `${id}: ${problem}`);
    });

    expect(problems).toEqual([]);
  });
});

describe("a translation", () => {
  it("of a guide keeps the sections, the commands and the links", () => {
    const english = "## Run\n\nRun `qualis`, see [usage](usage.html).\n\n```bash\nqualis analyze\n```\n";

    expect(TranslationCheck.guide(english, english.replace("## Run\n\nRun", "## Avvio\n\nAvvia"))).toEqual([]);
    expect(TranslationCheck.guide(english, english.replace("qualis analyze", "qualis analizza"))).toHaveLength(2);
    expect(TranslationCheck.guide(english, english.replace("usage.html", "uso.html"))).toHaveLength(2);
    expect(() => TranslationCheck.guide(english, "Avvia")).toThrow('no heading for "run"');
  });

  it("of a rule is used while the English texts are the ones it was made from", () => {
    const translation = {
      source: RuleTranslations.fingerprint(RULE),
      name: "Uno",
      description: "Usa `x`.",
      rationale: "Perché sì.",
      params: { max: "Limite." },
    };
    const translations = new RuleTranslations({ [RULE.id]: translation });

    expect(TranslationCheck.rule(RULE, translation)).toEqual([]);
    expect(TranslationCheck.rule(RULE, { ...translation, description: "Usa x.", params: {} })).toHaveLength(2);
    expect(translations.of(RULE)).toMatchObject({ name: "Uno", params: [{ name: "max", description: "Limite." }] });
    expect(translations.of({ ...RULE, name: "Two" }).name).toBe("Two");
    expect(translations.of({ ...RULE, id: "toString" }).name).toBe("One");
    expect(translations.stateOf(RULE)).toBe("current");
    expect(translations.stateOf({ ...RULE, name: "Two" })).toBe("outdated");
    expect(translations.stateOf({ ...RULE, id: "toString" })).toBe("missing");
  });

  it("of a guide says which English text it was made from", () => {
    const english = new GuideFile("---\ntitle: Usage\ndescription: How: to\n---\nText\n");
    const translated = new GuideFile(`---\ntitle: Uso\nsource: ${english.fingerprint}\n---\nTesto\n`);

    expect([english.title, english.description, english.body]).toEqual(["Usage", "How: to", "Text\n"]);
    expect(translated.translatedFrom).toBe(english.fingerprint);
    expect(new GuideFile("Changed").fingerprint).not.toBe(english.fingerprint);
  });
});

describe("a language that has only its line in the list", () => {
  const french = new Edition({ code: "fr", name: "Français", direction: "ltr", numbers: "fr-FR", dates: "fr-FR" });

  it("is in English, and the build can say what is not translated", () => {
    const { translation, guide, english } = french.guide("usage.md");

    expect([translation, guide.title]).toEqual(["missing", english.title]);
    expect(french.texts).toEqual(Edition.ENGLISH.texts);
    expect(french.rules).toEqual(Edition.ENGLISH.rules);
    expect(french.rulesWithTranslation("missing")).toHaveLength(french.rules.length);
    expect(french.rulesWithTranslation("outdated")).toEqual([]);
    expect(Edition.ENGLISH.rulesWithTranslation("missing")).toEqual([]);
  });
});

it("the English descriptions of the plugins are the ones of the plugins", () => {
  expect(plugins.map(({ id }) => Edition.ENGLISH.t(`plugin.${id}` as PagesKey))).toEqual(
    plugins.map(({ description }) => description),
  );
});

describe("the first visit", () => {
  it("opens the first language of the browser that Qualis has", () => {
    expect(FirstVisit.target(null, ["fr-FR", "de-AT", "it"])).toBe("de/index.html");
    expect(FirstVisit.target(null, ["zh-CN"])).toBe("zh-Hans/index.html");
    expect(FirstVisit.target(null, ["zh-TW", "ja"])).toBe("ja/index.html");
    expect(FirstVisit.target(null, ["en-GB", "it"])).toBeNull();
    expect(FirstVisit.target(null, ["fr"])).toBeNull();
  });

  it("opens the language the reader chose, whatever the browser asks for", () => {
    expect(FirstVisit.target("en", ["it"])).toBeNull();
    expect(FirstVisit.target("ru", ["en"])).toBe("ru/index.html");
    expect(FirstVisit.target("xx", ["it"])).toBe("it/index.html");
  });
});
