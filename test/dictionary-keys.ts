import fs from "node:fs";
import path from "node:path";

/** Finds the keys of the dictionaries of the UI that its code no longer names. */
export class DictionaryKeys {
  private static readonly UI = path.resolve(import.meta.dirname, "../packages/ui");
  private static readonly FOLDERS = ["app", "components", "lib"];

  /** The keys of the English dictionary, `area.name`. */
  static all(): string[] {
    const folder = path.join(DictionaryKeys.UI, "dictionaries/en");

    return fs.readdirSync(folder).flatMap((file) => {
      const areas = JSON.parse(fs.readFileSync(path.join(folder, file), "utf8")) as Record<string, object>;

      return Object.entries(areas).flatMap(([area, texts]) => Object.keys(texts).map((name) => `${area}.${name}`));
    });
  }

  static unused(): string[] {
    return DictionaryKeys.notNamed(DictionaryKeys.all(), DictionaryKeys.code());
  }

  /** A key is named whole ("page.code"), or by a template that begins with its area (`gate.${scope}.${metric}`). */
  static notNamed(keys: readonly string[], code: string): string[] {
    const whole = new Set([...code.matchAll(/["'`]([a-z][\w-]*(?:\.[\w-]+)+)["'`]/gi)].map(([, key]) => key));
    const templates = [...code.matchAll(/`([a-z]\w*\.(?:[\w.-]|\$\{[^`{}]*\})*)`/gi)]
      .map(([, template = ""]) => template.split(/\$\{[^{}]*\}/))
      .filter((parts) => parts.length > 1)
      .map((parts) => {
        const pattern = parts.map((part) => part.replaceAll(".", String.raw`\.`)).join(String.raw`[\w-]+`);

        return new RegExp(`^${pattern}$`);
      });

    return keys.filter((key) => !whole.has(key) && !templates.some((template) => template.test(key)));
  }

  private static code(): string {
    return DictionaryKeys.FOLDERS.flatMap((folder) => {
      const root = path.join(DictionaryKeys.UI, folder);

      return fs
        .readdirSync(root, { recursive: true, encoding: "utf8" })
        .filter((name) => /\.tsx?$/.test(name))
        .map((name) => fs.readFileSync(path.join(root, name), "utf8"));
    }).join("\n");
  }
}
