"use client";

import { Copy } from "lucide-react";
import { useState } from "react";
import type { DocsPage } from "../../types/docs-data.ts";
import { useDocsHost } from "../../lib/docs-context.tsx";
import { DocsBlocks } from "./components/DocsBlocks/index.tsx";
import { DocsNotice } from "./components/DocsNotice.tsx";
import { DocsPager } from "./components/DocsPager.tsx";

/**
 * A page of the documentation: its group, title and lead, its content and the links to its neighbours. With
 * `copyMarkdown`, a button copies the page's Markdown (the website offers it for readers who pass pages to a tool).
 */
export function DocsArticle({ page, copyMarkdown = false }: { page: DocsPage; copyMarkdown?: boolean }) {
  const {
    looks,
    i18n: { t },
  } = useDocsHost();
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard?.writeText(page.markdown).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  return (
    <article className={looks.article}>
      <div className={looks.head}>
        <span className={looks.group}>{page.group}</span>
        {copyMarkdown && page.markdown && (
          <button type="button" className={looks.copyPage} onClick={copy}>
            <Copy aria-hidden />
            <span>{t(copied ? "code.copied" : "page.copyMarkdown")}</span>
          </button>
        )}
      </div>
      {page.translation && <DocsNotice slug={page.slug} translation={page.translation} />}
      <div lang={page.translation === "missing" ? "en" : undefined} className="contents">
        <h1 className={looks.title}>{page.title}</h1>
        {page.description && <p className={looks.lead}>{page.description}</p>}
        <div className={looks.prose}>
          <DocsBlocks blocks={page.blocks} />
        </div>
      </div>
      <DocsPager prev={page.prev} next={page.next} />
    </article>
  );
}
