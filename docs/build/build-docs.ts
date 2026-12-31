// Builds the documentation, written once and shown by two hosts:
// - the website in docs/site: every page rendered to HTML by the components of docs/components, with the client
//   script that hydrates them (assets/client.js);
// - the data the web UI renders /docs from, with the same components, in docs/site/data.
//
// Guide pages come from docs/content/*.md; rule pages are generated from the rule metadata the plugins publish, so
// the documentation always matches the rules that actually run.
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "rolldown";
import { Languages } from "@qualis/i18n";
import { SCHEMA_NAMES, schemaPath } from "@qualis/schema";
import type { SitePageProps } from "../website/types/site-page-props.ts";
import { bundleOptions } from "./bundle-options.ts";
import { buildData } from "./data.ts";
import { DocLinks } from "../lib/doc-links.ts";
import { Edition } from "./edition.ts";
import { DOCS, OUT } from "./settings.ts";

const DATA = path.join(OUT, "data");
const WORK = path.join(OUT, ".build");

/** What the bundled docs/website/render.tsx renders: the pages and the logo (the favicon). */
type Renderer = {
  renderPage: (props: SitePageProps, languages: readonly string[]) => string;
  renderLogo: () => string;
};

async function serverRenderer(file: string): Promise<Renderer> {
  const module: unknown = await import(pathToFileURL(file).href);

  if (!isRenderer(module)) {
    throw new TypeError(`${file} does not export renderPage and renderLogo`);
  }

  return module;
}

function isRenderer(value: unknown): value is Renderer {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof Reflect.get(value, "renderPage") === "function" &&
    typeof Reflect.get(value, "renderLogo") === "function"
  );
}

async function writeJson(file: string, value: unknown): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(value));
}

await rm(OUT, { recursive: true, force: true });
await mkdir(path.join(OUT, "assets"), { recursive: true });

const editions = await Promise.all(
  Languages.ALL.map(async (language) => {
    const edition = new Edition(language);

    return { edition, folder: DocLinks.folder(language.code), ...(await buildData(edition)) };
  }),
);

// The data of the web UI: English at the root, the other languages in their folders. The Markdown is only for the website.
for (const { edition, folder, pages, nav, search } of editions) {
  const data = path.join(DATA, folder);

  await writeJson(path.join(data, "nav.json"), nav);
  await writeJson(path.join(data, "search.json"), search);

  if (!edition.isEnglish) {
    await writeJson(path.join(data, "rules.json"), edition.translations);
  }

  for (const page of pages) {
    await writeJson(path.join(data, "pages", `${page.slug}.json`), { ...page, markdown: "" });
  }
}

// The website: every page rendered on the server, hydrated in the browser.
await build(bundleOptions("render.tsx", path.join(WORK, "render.mjs"), "node"));
await build(bundleOptions("client.tsx", path.join(OUT, "assets/client.js"), "browser"));
await build(bundleOptions("lib/open-first-visit.ts", path.join(OUT, "assets/first-visit.js"), "browser"));

const renderer = await serverRenderer(path.join(WORK, "render.mjs"));

/** The languages a page is in, by its slug. */
const languages = new Map<string, string[]>();

for (const { edition, pages } of editions) {
  for (const { slug } of pages.filter((page) => page.translation !== "missing")) {
    languages.set(slug, [...(languages.get(slug) ?? []), edition.language.code]);
  }
}

for (const { edition, folder, pages, nav, search } of editions) {
  const { code } = edition.language;

  for (const page of pages) {
    const file = path.join(OUT, folder, `${page.slug}.html`);
    const props = { page, nav, language: code, texts: edition.texts };

    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, renderer.renderPage(props, languages.get(page.slug) ?? []));
  }

  await writeFile(
    path.join(OUT, "assets", edition.isEnglish ? "search-index.js" : `search-index.${code}.js`),
    `window.QUALIS_SEARCH=${JSON.stringify(search)};\n`,
  );
}

await rm(WORK, { recursive: true, force: true });

await writeFile(path.join(OUT, "assets/logo.svg"), renderer.renderLogo());

await mkdir(path.join(OUT, "schemas"), { recursive: true });

for (const name of SCHEMA_NAMES) {
  await copyFile(schemaPath(name), path.join(OUT, "schemas", `${name}.schema.json`));
}

execFileSync(
  path.join(DOCS, "node_modules/.bin/tailwindcss"),
  ["-i", path.join(DOCS, "src/styles.css"), "-o", path.join(OUT, "assets/styles.css"), "--minify"],
  { stdio: "inherit" },
);

console.log(
  `Documentation written to ${path.relative(process.cwd(), OUT) || "."} (${Edition.ENGLISH.rules.length} rules, ` +
    `${editions[0]?.pages.length ?? 0} pages in ${editions.length} languages).`,
);

for (const { edition, pages } of editions) {
  for (const translation of ["missing", "outdated"] as const) {
    const slugs = pages.filter((page) => page.translation === translation).map(({ slug }) => slug);

    if (slugs.length > 0) {
      console.warn(
        `${edition.language.name}: ${slugs.length} pages with the translation ${translation}: ${slugs.join(", ")}`,
      );
    }

    const rules = edition.rulesWithTranslation(translation);

    if (rules.length > 0) {
      const shown = rules.slice(0, 10).join(", ") + (rules.length > 10 ? ", …" : "");

      console.warn(`${edition.language.name}: ${rules.length} rules with the translation ${translation}: ${shown}`);
    }
  }
}
