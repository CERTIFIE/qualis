"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Copy } from "@/components/icons";

export function CopyButton({ text, label }: { text: string; label?: string }) {
  const t = useTranslations("common.copy");
  const [done, setDone] = useState(false);

  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        });
      }}
    >
      <Copy aria-hidden strokeWidth={1.75} />
      {done ? t("done") : (label ?? t("label"))}
    </button>
  );
}
