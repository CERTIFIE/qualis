"use client";

import { useState } from "react";
import { Copy } from "@/components/icons";

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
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
      {done ? "Copied" : label}
    </button>
  );
}
