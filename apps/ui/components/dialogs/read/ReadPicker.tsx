"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { FileUpload } from "@/components/icons";
import { rich } from "@/i18n/rich";
import { Banner } from "../Banner";

/** The drop zone of a report.json, what happens to it, and the way to the import dialog. */
export function ReadPicker({ onFile, onSwitch }: { onFile: (file: File | undefined) => void; onSwitch: () => void }) {
  const t = useTranslations("dialogs.read");
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3.5">
      <button
        type="button"
        className={`drop${over ? " over" : ""}`}
        data-autofocus
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          onFile(e.dataTransfer.files[0]);
        }}
      >
        <FileUpload aria-hidden className="mx-auto" />
        <div className="mt-1.5 text-fg">{t.rich("drop", rich)}</div>
        <div className="mt-0.5 text-xs text-faint">{t("checked")}</div>
      </button>
      <input ref={input} type="file" accept=".json,application/json" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      <Banner>{t.rich("stored", rich)}</Banner>
      <div className="text-[12.5px] text-faint">
        {t.rich("switch", {
          ...rich,
          link: (chunks) => (
            <a
              href="#"
              className="link"
              onClick={(e) => {
                e.preventDefault();
                onSwitch();
              }}
            >
              {chunks}
            </a>
          ),
        })}
      </div>
    </div>
  );
}
