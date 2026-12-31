"use client";

import { useState } from "react";
import { Copy } from "@/lib/icons";
import type { CopyButtonProps } from "./types/copy-button-props";
import { useI18n } from "#i18n";

export function CopyButton({ text, label, className }: CopyButtonProps) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  const copy = async () => {
    // Browsers have no clipboard on a page that is not secure (http, but on this computer).
    if (!("clipboard" in navigator)) {
      return;
    }

    await navigator.clipboard.writeText(text);
    setDone(true);
    setTimeout(() => setDone(false), 1500);
  };

  return (
    <button type="button" className={className} onClick={() => void copy()}>
      <Copy aria-hidden strokeWidth={1.75} />
      {done ? t("action.copied") : (label ?? t("action.copy"))}
    </button>
  );
}
