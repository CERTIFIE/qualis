"use client";

import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { DocsAppLooks } from "./lib/docs-app-looks";
import { DocLinks } from "@docs/lib/doc-links.ts";
import { DocsHostContext } from "@docs/lib/docs-context.tsx";
import { DocsI18n } from "@docs/lib/docs-i18n.ts";
import type { DocsTexts } from "@docs/types/docs-texts.ts";
import { DocsDictionaries } from "@/lib/docs-dictionaries";
import { useI18n } from "#i18n";

/** The UI as host of the documentation components: /docs links, followed by next/link inside the app. */
export function DocsAppHost({
  siteUrl,
  texts = DocsDictionaries.ENGLISH,
  children,
}: {
  siteUrl: string;
  /** The texts of the components in the language of the page. */
  texts?: DocsTexts;
  children: ReactNode;
}) {
  const { language } = useI18n();
  const host = useMemo(
    () => ({
      links: new DocLinks("app", "index", siteUrl),
      Link,
      looks: DocsAppLooks.ALL,
      i18n: new DocsI18n(language, texts),
    }),
    [siteUrl, language, texts],
  );

  return <DocsHostContext.Provider value={host}>{children}</DocsHostContext.Provider>;
}
