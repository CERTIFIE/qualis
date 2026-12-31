// The documentation in one language: its texts, its guides and its rules, in English where a translation is missing.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { Languages, Translator, type Language, type MessageKey, type MessageParameters } from "@qualis/i18n";
import type { PluginManifest } from "@qualis/schema";
import type english from "../dictionaries/en/pages.json";
import { RuleTranslations } from "../lib/rule-translations.ts";
import type { DocsTexts } from "../types/docs-texts.ts";
import type { RuleTranslation } from "../types/rule-translation.ts";
import { GuideFile } from "./guide-file.ts";
import { allRules, plugins, type DocRule } from "./plugins.ts";
import { DOCS } from "./settings.ts";

/** The texts of the generated pages: `dictionaries/<language>/pages.json`. */
export type PagesTexts = typeof english;
export type PagesKey = MessageKey<PagesTexts>;

/** A guide as a language has it: translated, translated from an English text that has changed since, or in English. */
export interface EditionGuide {
  guide: GuideFile;
  english: GuideFile;
  translation: "current" | "outdated" | "missing";
}

function json(file: string): unknown {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : undefined;
}

export class Edition {
  static readonly ENGLISH = new Edition(Languages.ENGLISH);

  readonly language: Language;
  /** The texts of the components. */
  readonly texts: DocsTexts;
  readonly plugins: PluginManifest[];
  readonly rules: DocRule[];
  /** The rules in this language, by id; empty in English. */
  readonly translations: Readonly<Record<string, RuleTranslation>>;
  private readonly pages: Translator<PagesTexts>;

  constructor(language: Language) {
    this.language = language;
    this.texts = this.dictionary("interface") as DocsTexts;
    this.pages = new Translator(language, this.dictionary("pages") as PagesTexts);

    this.translations = Object.fromEntries(
      plugins.flatMap(({ id }) => {
        const rules = json(this.file("rules", `${id}.json`)) as Record<string, RuleTranslation> | undefined;

        return Object.entries(rules ?? {});
      }),
    );

    const translations = new RuleTranslations(this.translations);

    this.plugins = plugins.map((plugin) => ({ ...plugin, description: this.descriptionOf(plugin) }));

    this.rules = allRules.map((rule) => ({
      ...translations.of(rule),
      plugin: this.plugins.find((p) => p.id === rule.plugin.id) ?? rule.plugin,
    }));
  }

  get isEnglish(): boolean {
    return this.language.code === Languages.ENGLISH.code;
  }

  readonly t = (key: PagesKey, parameters?: MessageParameters): string => this.pages.text(key, parameters);

  /** A guide of docs/content: the file of the language, `<language>/<name>`, or the English one. */
  guide(name: string): EditionGuide {
    const original = GuideFile.read(path.join(DOCS, "content", name));
    const file = path.join(DOCS, "content", this.language.code, name);

    if (this.isEnglish || !existsSync(file)) {
      return { guide: original, english: original, translation: this.isEnglish ? "current" : "missing" };
    }

    const guide = GuideFile.read(file);

    return {
      guide,
      english: original,
      translation: guide.translatedFrom === original.fingerprint ? "current" : "outdated",
    };
  }

  /** The ids of the rules shown in English because their translation is missing or outdated. */
  rulesWithTranslation(state: "outdated" | "missing"): string[] {
    const translations = new RuleTranslations(this.translations);

    return this.isEnglish ? [] : allRules.filter((rule) => translations.stateOf(rule) === state).map(({ id }) => id);
  }

  private descriptionOf({ id, description = "" }: PluginManifest): string {
    return this.isEnglish ? description : this.t(`plugin.${id}` as PagesKey);
  }

  private dictionary(name: "interface" | "pages"): unknown {
    const source = json(path.join(DOCS, "dictionaries/en", `${name}.json`)) as object;

    return { ...source, ...(json(this.file("dictionaries", `${name}.json`)) as object | undefined) };
  }

  private file(folder: string, name: string): string {
    return path.join(DOCS, folder, this.language.code, name);
  }
}
