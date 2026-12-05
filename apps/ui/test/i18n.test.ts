import { isArgumentElement, isPluralElement, isSelectElement, isTagElement, parse } from "@formatjs/icu-messageformat-parser";
import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { LOCALES } from "../i18n/locales";
import { messages } from "../i18n/messages";
import { serverMessage, translateMessage } from "../i18n/server-message";

type Tree = { [key: string]: string | Tree };

/** Every message of a dictionary, by its dotted key. */
function flatten(tree: Tree, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();

  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;

    if (typeof value === "string") {
      out.set(path, value);
    } else {
      for (const [k, v] of flatten(value, path)) {
        out.set(k, v);
      }
    }
  }

  return out;
}

interface Slots {
  /** Arguments, with whether they need a number (plural and selectordinal). */
  args: Map<string, boolean>;
  tags: Set<string>;
}

/** The arguments ({name}, {count, plural, …}) and the tags (<b>) a message uses. */
function slots(message: string, found: Slots = { args: new Map(), tags: new Set() }, elements = parse(message)): Slots {
  for (const element of elements) {
    if (isTagElement(element)) {
      found.tags.add(element.value);
      slots(message, found, element.children);
    } else if (isPluralElement(element) || isSelectElement(element)) {
      found.args.set(element.value, isPluralElement(element) || found.args.get(element.value) === true);

      for (const option of Object.values(element.options)) {
        slots(message, found, option.value);
      }
    } else if (isArgumentElement(element) && !found.args.has(element.value)) {
      found.args.set(element.value, false);
    }
  }

  return found;
}

const english = flatten(messages.en as unknown as Tree);

describe("dictionaries", () => {
  it.each(LOCALES)("%s has the same keys as English", (locale) => {
    const keys = [...flatten(messages[locale] as unknown as Tree).keys()].sort();

    expect(keys).toEqual([...english.keys()].sort());
  });

  // A language may leave out an argument (Italian needs no plural where English does), but never use one English
  // does not have, and the tags are the same.
  it.each(LOCALES)("%s uses only English arguments and the same tags in every message", (locale) => {
    const translated = flatten(messages[locale] as unknown as Tree);
    const different = [...english]
      .filter(([key, text]) => {
        const source = slots(text);
        const target = slots(translated.get(key) ?? "");

        return [...target.args.keys()].some((a) => !source.args.has(a)) || [...target.tags].sort().join() !== [...source.tags].sort().join();
      })
      .map(([key]) => key);

    expect(different).toEqual([]);
  });

  it.each(LOCALES)("every %s message formats", (locale) => {
    const errors: string[] = [];
    const t = createTranslator({ locale, messages: messages[locale], onError: (error) => errors.push(error.message) });

    for (const [key, text] of flatten(messages[locale] as unknown as Tree)) {
      const found = slots(text);
      const values: Record<string, string | number | ((chunks: string) => string)> = {};

      for (const [name, numeric] of found.args) {
        values[name] = numeric ? 2 : "x";
      }

      for (const tag of found.tags) {
        values[tag] = (chunks: string) => chunks;
      }

      t.markup(key as never, values as never);
    }

    expect(errors).toEqual([]);
  });
});

describe("server messages", () => {
  it("are translated where they are shown, with their details", () => {
    const en = createTranslator({ locale: "en", messages: messages.en, namespace: "server" });
    const it_ = createTranslator({ locale: "it", messages: messages.it, namespace: "server" });
    const message = serverMessage("invalidReport", undefined, [serverMessage("schemaInvalid", { path: "/project" })]);

    expect(translateMessage(en, message)).toBe("Not a valid Qualis report: /project is invalid");
    expect(translateMessage(it_, message)).toBe("Non è un report Qualis valido: /project non è valido");
    expect(translateMessage(en, serverMessage("hostNotAllowed", { host: "x", name: "none" }))).toContain("QUALIS_ALLOWED_HOSTS=NAME");
  });
});
