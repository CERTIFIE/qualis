"use client";

import { Copy } from "lucide-react";
import { useEffect, useState } from "react";
import type { DocCodePanel } from "../../../../../types/doc-tree.ts";
import type { DocsHost } from "../../../../../types/docs-host.ts";
import { useDocsHost } from "../../../../../lib/docs-context.tsx";

/** The key of the remembered tab, and the event that tells every tabbed block on the page to show it. */
const TAB_KEY = "qualis-tab";

/** The tab a reader chose last (npm, pnpm…), remembered by the browser; null when none or storage is unavailable. */
function rememberedTab(): string | null {
  try {
    return localStorage.getItem(TAB_KEY);
  } catch {
    return null;
  }
}

function rememberTab(label: string): void {
  try {
    localStorage.setItem(TAB_KEY, label);
  } catch {
    // Storage can be unavailable (private mode, file:// pages): the choice holds for this page only.
  }

  window.dispatchEvent(new CustomEvent(TAB_KEY, { detail: label }));
}

/** The titles of the examples of a rule page, with the colour and the text of each. */
const EXAMPLES = {
  Noncompliant: { tone: "danger", text: "code.noncompliant" },
  Compliant: { tone: "success", text: "code.compliant" },
} as const;

const isExample = (title: string): title is keyof typeof EXAMPLES => Object.hasOwn(EXAMPLES, title);

/** The title of a block as the reader sees it: the ones of the examples are in their language, with a colour. */
function headingOf(title: string, { t }: DocsHost["i18n"]): { text: string; tone?: "danger" | "success" } {
  if (isExample(title)) {
    const { tone, text } = EXAMPLES[title];

    return { text: t(text), tone };
  }

  return { text: title || " " };
}

/**
 * A code block with a copy button; several panels are tabs (npm, pnpm, yarn). The chosen tab is remembered and shown
 * by every tabbed block that has it.
 */
export function DocsCode({ title, panels }: { title: string; panels: readonly DocCodePanel[] }) {
  const { looks, i18n } = useDocsHost();
  const { t } = i18n;
  const [selected, setSelected] = useState(panels[0]?.label ?? "");
  const [copied, setCopied] = useState(false);
  const tabbed = panels.length > 1;
  const heading = headingOf(title, i18n);

  useEffect(() => {
    if (!tabbed) {
      return;
    }

    const show = (label: string | null) => {
      if (label !== null && panels.some((p) => p.label === label)) {
        setSelected(label);
      }
    };
    const onChoice = (e: Event) => show(e instanceof CustomEvent ? String(e.detail) : null);

    show(rememberedTab());
    window.addEventListener(TAB_KEY, onChoice);

    return () => window.removeEventListener(TAB_KEY, onChoice);
  }, [panels, tabbed]);

  const copy = () => {
    const code = panels.find((p) => p.label === selected)?.code ?? panels[0]?.code ?? "";

    void navigator.clipboard?.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  return (
    <div className={`${looks.code} not-prose`}>
      <div className={looks.codeHead} role={tabbed ? "tablist" : undefined}>
        {tabbed ? (
          panels.map((p) => (
            <button
              key={p.label}
              type="button"
              className={looks.codeTab}
              role="tab"
              aria-selected={p.label === selected}
              onClick={() => rememberTab(p.label)}
            >
              {p.label}
            </button>
          ))
        ) : (
          <span className={looks.codeTitle} data-tone={heading.tone}>
            {heading.text}
          </span>
        )}
        <button type="button" className={looks.codeCopy} aria-label={t("code.copyCode")} onClick={copy}>
          <Copy aria-hidden />
          <span>{t(copied ? "code.copied" : "code.copy")}</span>
        </button>
      </div>
      {panels.map((p) => (
        <pre key={p.label} className={looks.codeText} hidden={tabbed && p.label !== selected}>
          <code>{p.code}</code>
        </pre>
      ))}
    </div>
  );
}
