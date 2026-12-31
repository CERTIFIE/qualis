import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { RuleTranslations } from "@docs/lib/rule-translations.ts";
import type { DocsNav, DocsPage, DocsSearchEntry } from "@docs/types/docs-data.ts";
import type { RuleTranslation } from "@docs/types/rule-translation.ts";
import { Languages, type Language } from "@qualis/i18n";

/**
 * The documentation shown under /docs: the data `pnpm docs:build` writes in docs/site/data, rendered with the
 * components of docs/components (bundled with the UI). QUALIS_DOCS_DIR points elsewhere (Docker: /app/docs); the
 * default is the repository's folder, seen from packages/ui (`pnpm ui`, `pnpm ui:dev`). English is at the root, the other
 * languages in their folders; what a language does not have is in English.
 */
export class DocsData {
  /** The navigation; null when the documentation has not been built. */
  static async nav(language: Language = Languages.ENGLISH): Promise<DocsNav | null> {
    return (await DocsData.read("nav.json", language)) as DocsNav | null;
  }

  /** The search index of the pages and the rules. */
  static async search(language: Language = Languages.ENGLISH): Promise<DocsSearchEntry[]> {
    return ((await DocsData.read("search.json", language)) as DocsSearchEntry[] | null) ?? [];
  }

  /** The page of a /docs path (no segments: the introduction). Null for an unknown or unsafe path. */
  static async page(
    segments: readonly string[] = [],
    language: Language = Languages.ENGLISH,
  ): Promise<DocsPage | null> {
    const slug = segments.length ? segments.map((s) => decodeURIComponent(s)).join("/") : "index";

    if (!/^[a-z0-9-]+(\/[a-z0-9_.-]+)*$/i.test(slug) || slug.split("/").some((s) => s === "." || s === "..")) {
      return null;
    }

    return (await DocsData.read(`pages/${slug}.json`, language)) as DocsPage | null;
  }

  /** The rules of the plugins of Qualis in a language: the reports have them in English. */
  static async rules({ code }: Language): Promise<RuleTranslations> {
    const isEnglish = code === Languages.ENGLISH.code;

    return new RuleTranslations(
      isEnglish ? {} : (((await DocsData.file(`${code}/rules.json`)) as Record<string, RuleTranslation> | null) ?? {}),
    );
  }

  /** A file of the data in a language, else in English. */
  private static async read(file: string, { code }: Language): Promise<unknown> {
    const translated = code === Languages.ENGLISH.code ? null : await DocsData.file(`${code}/${file}`);

    return translated ?? DocsData.file(file);
  }

  /** A file of the data, which `pnpm docs:build` wrote; null when it is not there. */
  private static async file(file: string): Promise<unknown> {
    const folder = path.resolve(
      /*turbopackIgnore: true*/ process.env.QUALIS_DOCS_DIR ?? path.join(process.cwd(), "../../docs/site/data"),
    );

    try {
      return JSON.parse(await readFile(path.join(folder, file), "utf8"));
    } catch {
      return null;
    }
  }
}
