// Generates the static documentation site in docs/site, and in docs/site/app the same pages as data for the web UI,
// which shows the documentation inside its own layout (/docs).
//
// Guide pages come from docs/content/*.md; rule pages are generated from the
// rule metadata published by the plugins, so the documentation always matches
// the rules that actually run.

import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { SCHEMA_NAMES, schemaPath } from "@qualis/schema";
import { DOCS, OUT, APP, CONTENT, VERSION, REPOSITORY, REPO_URL, CHANNEL, SOURCE_REF, RELEASE_TAG, RELEASE_URL, DOWNLOAD_URL, NPM_SCOPE, SITE_URL, sourceUrl, treeUrl } from "./settings.mjs";
import { plugins, allRules, ruleUrl, TYPE_LABEL } from "./catalog.mjs";
import { NAV, ORDER, groupOf } from "./nav.mjs";
import { icons } from "./html.mjs";
import { frontmatter, renderMarkdown } from "./markdown.mjs";
import { layout } from "./layout.mjs";
import { pluginRulesMarkdown, sourcesMarkdown, ruleMarkdown, catalogHtml, downloadsMarkdown } from "./rule-pages.mjs";

const PLACEHOLDERS = {
  version: () => VERSION,
  "release-tag": () => RELEASE_TAG,
  "release-url": () => RELEASE_URL,
  "download-url": () => DOWNLOAD_URL,
  downloads: downloadsMarkdown,
  "repo-url": () => REPO_URL,
  "tree-url": () => `${REPO_URL}/tree/${SOURCE_REF}`,
  "ui-image": () => `ghcr.io/${REPOSITORY.toLowerCase()}-ui`,
  "npm-scope": () => NPM_SCOPE,
  "npm-tag": () => (CHANNEL === "beta" ? "@beta" : ""),
  "site-url": () => SITE_URL,
  "rule-count": () => String(allRules.length),
  "source-count": () => String(new Set(allRules.flatMap((r) => r.references.map((x) => x.url))).size),
  sources: sourcesMarkdown,
};

// ---------------------------------------------------------------------------
// Build
// ---------------------------------------------------------------------------

await rm(OUT, { recursive: true, force: true });

await mkdir(path.join(OUT, "assets"), { recursive: true });

await mkdir(APP, { recursive: true });

const search = [];

/** Classes the web UI already uses for its own components: in its pages they get a `doc-` prefix. */
const APP_CLASSES = new Set(["code", "code-head", "code-title", "badge"]);

/**
 * A page body for the web UI: relative `.html` links become absolute /docs paths (index is /docs), and the classes in
 * APP_CLASSES are prefixed.
 */
function appHtml(html, slug) {
  const classes = html.replace(/class="([^"]*)"/g, (_, list) => `class="${list.split(" ").map((c) => (APP_CLASSES.has(c) ? `doc-${c}` : c)).join(" ")}"`);

  return classes.replace(/href="(?![a-z]+:|\/|#)([^"#]*?)\.html(#[^"]*)?"/g, (_, target, hash = "") => {
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(slug), target));

    return `href="/docs${resolved === "index" ? "" : `/${resolved}`}${hash}"`;
  });
}

const appUrl = (url) => {
  const slug = url.replace(/\.html$/, "");

  return slug === "index" ? "/docs" : `/docs/${slug}`;
};

async function emit(slug, page) {
  const file = path.join(OUT, `${slug}.html`);

  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, layout({ slug, ...page }));
  const position = ORDER.findIndex((o) => o.slug === slug);
  const neighbour = (o) => (o ? { title: o.title, href: appUrl(o.slug) } : null);
  const data = {
    slug,
    title: page.title,
    description: page.description ?? "",
    group: groupOf(slug),
    html: appHtml(page.body, slug),
    toc: (page.toc ?? []).filter((t) => t.depth >= 2),
    wide: Boolean(page.wide),
    prev: position > 0 ? neighbour(ORDER[position - 1]) : null,
    next: position >= 0 ? neighbour(ORDER[position + 1]) : null,
  };
  const json = path.join(APP, "pages", `${slug}.json`);

  await mkdir(path.dirname(json), { recursive: true });
  await writeFile(json, JSON.stringify(data));
}

// Guide pages.
for (const file of (await readdir(CONTENT)).filter((f) => f.endsWith(".md"))) {
  const slug = file.replace(/\.md$/, "");
  const { data, body } = frontmatter(await readFile(path.join(CONTENT, file), "utf8"));
  const markdown = body.replace(/\{\{([a-z-]+)\}\}/g, (_, name) => {
    if (!PLACEHOLDERS[name]) {
      throw new Error(`${file}: unknown placeholder {{${name}}}`);
    }

    return PLACEHOLDERS[name]();
  });
  const { html, toc } = renderMarkdown(markdown);

  await emit(slug, { title: data.title, description: data.description, body: html, toc, markdown: `# ${data.title}\n\n${markdown}`, source: sourceUrl(`docs/content/${file}`) });
  search.push({ kind: "page", section: groupOf(slug), title: data.title, url: `${slug}.html`, text: `${data.description ?? ""} ${toc.map((t) => t.text).join(" · ")}` });
}

// Rule pages.
for (const rule of allRules) {
  const slug = ruleUrl(rule).replace(/\.html$/, "");
  const markdown = ruleMarkdown(rule);
  const { html, toc } = renderMarkdown(markdown);

  await emit(slug, { title: rule.name, description: `${TYPE_LABEL[rule.type]} rule of the ${rule.plugin.name} plugin.`, body: html, toc, markdown: `# ${rule.name}\n\n${markdown}`, source: treeUrl(`plugins/${rule.plugin.id}`) });
  search.push({ kind: "rule", section: "Rule", title: rule.name, url: `${slug}.html`, text: `${rule.id} ${rule.tags.join(" ")} ${rule.description}` });
}

// Rule lists per plugin and catalog.
for (const plugin of plugins) {
  const markdown = pluginRulesMarkdown(plugin);
  const { html, toc } = renderMarkdown(markdown);

  await emit(`rules/${plugin.id}`, { title: `${plugin.name} rules`, description: `Every rule of the ${plugin.name} plugin, grouped by quality characteristic.`, body: html, toc, markdown });
  search.push({ kind: "page", section: "Rules", title: `${plugin.name} rules`, url: `rules/${plugin.id}.html`, text: plugin.description });
}

await emit("rules/index", {
  title: "All rules",
  description: `${allRules.length} rules. Each one is derived from official documentation and lists its sources.`,
  body: catalogHtml(),
  wide: true,
});

search.push({ kind: "page", section: "Rules", title: "All rules", url: "rules/index.html", text: "catalog filter rules by language type severity" });

// Assets.
await writeFile(path.join(OUT, "assets/search-index.js"), `window.QUALIS_SEARCH=${JSON.stringify(search)};\n`);

await writeFile(path.join(APP, "search.json"), JSON.stringify(search.map((entry) => ({ ...entry, url: appUrl(entry.url) }))));

await writeFile(
  path.join(APP, "nav.json"),
  JSON.stringify({ version: VERSION, groups: NAV.map((g) => ({ title: g.title, icon: g.icon, items: g.items.map(([slug, title]) => ({ title, href: appUrl(slug) })) })) }),
);

await copyFile(path.join(DOCS, "src/app.js"), path.join(OUT, "assets/app.js"));

await writeFile(path.join(OUT, "assets/logo.svg"), icons["shield-check"].replace("<svg", '<svg style="color:#378ADD"'));

await mkdir(path.join(OUT, "schemas"), { recursive: true });

for (const name of SCHEMA_NAMES) {
  await copyFile(schemaPath(name), path.join(OUT, "schemas", `${name}.schema.json`));
}

execFileSync(path.join(DOCS, "node_modules/.bin/tailwindcss"), ["-i", path.join(DOCS, "src/styles.css"), "-o", path.join(OUT, "assets/styles.css"), "--minify"], { stdio: "inherit" });

const pageCount = search.length;

console.log(`Documentation written to ${path.relative(process.cwd(), OUT) || "."} (${pageCount} pages, ${allRules.length} rules).`);
