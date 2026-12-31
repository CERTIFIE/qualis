import { useState } from "react";
import type { DocsSearch } from "@docs/lib/docs-search.ts";
import { useI18n } from "#i18n";
import { DocsSearchIndex } from "./docs-search-index";

/** The pages and rules of the documentation that a query finds, and the one the arrows have reached. */
export function useDocsSuggestions(query: string, isOn: boolean) {
  const { language } = useI18n();
  const [loaded, setLoaded] = useState<{ language: string; index: DocsSearch } | null>(null);
  const [active, setActive] = useState(0);
  const index = loaded?.language === language.code ? loaded.index : null;
  const hits = isOn && index && query.trim() ? index.find(query) : [];

  return {
    hits,
    active,
    /** Reads the index, the first time it is needed. */
    load: () => {
      if (isOn && !index) {
        void DocsSearchIndex.load(language).then((found) => setLoaded({ language: language.code, index: found }));
      }
    },
    restart: () => setActive(0),
    /** Moves by one, from the last to the first and back. */
    move: (step: 1 | -1) => setActive((a) => (a + step + hits.length) % hits.length),
  };
}
