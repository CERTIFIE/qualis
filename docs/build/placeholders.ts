// The {{placeholders}} of docs/content: values of the build (version, addresses) and generated Markdown.
import type { Edition } from "./edition.ts";
import { sourcesMarkdown } from "./sources.ts";
import {
  CHANNEL,
  DOWNLOAD_URL,
  NPM_SCOPE,
  RELEASE_TAG,
  RELEASE_URL,
  REPO_URL,
  REPOSITORY,
  SITE_URL,
  SOURCE_REF,
  VERSION,
} from "./settings.ts";

/** Download table of the release this site documents (docs/content/installation.md). */
export function downloadsMarkdown({ t }: Edition): string {
  if (CHANNEL === "dev") {
    return `${t("downloads.local", { url: RELEASE_URL })}\n`;
  }

  const files = [
    [`qualis-${VERSION}.tar.gz`, t("downloads.archive")],
    [`qualis-${VERSION}.zip`, t("downloads.zip")],
    [`qualis-docs-${VERSION}.zip`, t("downloads.docs")],
    ["SHA256SUMS.txt", t("downloads.checksums")],
  ];

  const rows = files.map(([f, d]) => `| [${f}](${DOWNLOAD_URL}/${f}) | ${d} |`).join("\n");

  return `| ${t("downloads.file")} | ${t("downloads.content")} |\n|---|---|\n${rows}\n\n${t("downloads.more", { tag: RELEASE_TAG, url: RELEASE_URL })}\n`;
}

export const PLACEHOLDERS: Record<string, (edition: Edition) => string> = {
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
  "rule-count": ({ rules }) => String(rules.length),
  "source-count": ({ rules }) => String(new Set(rules.flatMap((r) => r.references.map((x) => x.url))).size),
  sources: sourcesMarkdown,
};

// ---------------------------------------------------------------------------
