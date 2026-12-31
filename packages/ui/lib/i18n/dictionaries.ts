import { Languages, type Language } from "@qualis/i18n";
import code from "@/dictionaries/en/code.json";
import common from "@/dictionaries/en/common.json";
import gate from "@/dictionaries/en/gate.json";
import overview from "@/dictionaries/en/overview.json";
import projects from "@/dictionaries/en/projects.json";

/** The texts of the UI, by area; English says which ones there are. */
export type UiDictionary = typeof code & typeof common & typeof gate & typeof overview & typeof projects;

/** The dictionaries of the UI, `dictionaries/<language>/<part>.json`. */
export class Dictionaries {
  static readonly PARTS = ["code", "common", "gate", "overview", "projects"] as const;
  static readonly ENGLISH: UiDictionary = { ...code, ...common, ...gate, ...overview, ...projects };

  /** The texts in a language; the ones it does not have are in English. */
  static async of({ code: language }: Language): Promise<UiDictionary> {
    if (language === Languages.ENGLISH.code) {
      return Dictionaries.ENGLISH;
    }

    const parts = await Promise.all(Dictionaries.PARTS.map((part) => Dictionaries.part(language, part)));

    return Object.assign({}, Dictionaries.ENGLISH, ...parts) as UiDictionary;
  }

  private static async part(language: string, part: string): Promise<Partial<UiDictionary>> {
    const file = (await import(`../../dictionaries/${language}/${part}.json`)) as { default: Partial<UiDictionary> };

    return file.default;
  }
}
