// @vitest-environment jsdom
import { DictionaryCheck, Languages, type Dictionary } from "@qualis/i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageChoice } from "../components/header/LanguageChoice.tsx";
import { I18nProvider } from "../components/I18nProvider";
import { CurrentI18n } from "../lib/i18n/current-i18n.ts";
import { Dictionaries } from "../lib/i18n/dictionaries.ts";
import { language } from "./kit/headers.ts";

const refresh = vi.hoisted(() => vi.fn<() => void>());

vi.mock("next/headers", async () => (await import("./kit/headers.ts")).headers);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const translated = Languages.ALL.filter(({ code }) => code !== Languages.ENGLISH.code);

afterEach(() => {
  language.accepted = null;
  language.cookie = undefined;
});

describe("dictionaries of the UI", () => {
  it.each(translated)("$code has every text of English, with the same parameters", async (one) => {
    const parts = await Promise.all(
      Dictionaries.PARTS.map(
        async (part) => (await import(`../dictionaries/${one.code}/${part}.json`)) as { default: Dictionary },
      ),
    );
    const dictionary: Dictionary = Object.fromEntries(parts.flatMap((part) => Object.entries(part.default)));

    expect(DictionaryCheck.problems(Dictionaries.ENGLISH, dictionary, one)).toEqual([]);
  });

  it("gives the texts of a language", async () => {
    const italian = await Dictionaries.of(Languages.byCode("it") ?? Languages.ENGLISH);

    expect(italian.page.issues).toBe("Segnalazioni");
    expect(await Dictionaries.of(Languages.ENGLISH)).toBe(Dictionaries.ENGLISH);
  });
});

describe("language of a request", () => {
  it("is English when the browser asks for none that Qualis has", async () => {
    expect((await CurrentI18n.read()).language.code).toBe("en");

    language.accepted = "fi,nb;q=0.8";

    expect((await CurrentI18n.read()).language.code).toBe("en");
  });

  it("is the one of the browser until the reader chooses", async () => {
    language.accepted = "de-CH,de;q=0.9,en;q=0.5";

    expect((await CurrentI18n.read()).t("page.issues")).toBe("Befunde");

    language.cookie = "ja";

    expect((await CurrentI18n.read()).language.code).toBe("ja");
  });

  it("ignores a cookie with a language that does not exist", async () => {
    language.accepted = "es";
    language.cookie = "../en";

    expect((await CurrentI18n.read()).language.code).toBe("es");
  });
});

describe("choice of the language", () => {
  beforeEach(() => {
    refresh.mockClear();
  });

  it("lists every language in its own words, keeps the chosen one and draws the page again", async () => {
    const german = Languages.byCode("de") ?? Languages.ENGLISH;

    render(
      <I18nProvider language="de" dictionary={await Dictionaries.of(german)}>
        <LanguageChoice />
      </I18nProvider>,
    );

    const list = screen.getByRole<HTMLSelectElement>("combobox", { name: "Sprache" });

    expect([...list.options].map(({ text }) => text)).toEqual(Languages.ALL.map(({ name }) => name));
    expect(list.value).toBe("de");

    fireEvent.change(list, { target: { value: "zh-Hans" } });

    expect(document.cookie).toContain("qualis-language=zh-Hans");
    expect(refresh).toHaveBeenCalledOnce();
  });
});
