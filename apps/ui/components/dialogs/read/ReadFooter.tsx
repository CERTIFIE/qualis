"use client";

import { useTranslations } from "next-intl";
import type { ReadState } from "./useReadUpload";

/** The buttons of the read dialog: add or create once a valid report is checked, open the project of a duplicate. */
export function ReadFooter({ state, onClose }: { state: ReadState; onClose: () => void }) {
  const t = useTranslations("dialogs.read");
  const { step, preview, router, reset, save } = state;

  if (step !== "result" || !preview || preview.status === "invalid") {
    return (
      <>
        <button type="button" className="btn" onClick={onClose}>
          {t("cancel")}
        </button>
        <button type="button" className="btn primary" disabled>
          {t("add")}
        </button>
      </>
    );
  }

  if (preview.status === "duplicate") {
    return (
      <>
        <button type="button" className="btn" onClick={onClose}>
          {t("close")}
        </button>
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            onClose();
            router.push(`/p/${encodeURIComponent(preview.key)}`);
          }}
        >
          {t("openProject")}
        </button>
      </>
    );
  }

  return (
    <>
      <button type="button" className="btn" onClick={reset}>
        {t("another")}
      </button>
      <button type="button" className="btn primary" onClick={() => void save()}>
        {preview.status === "adds" ? t("addAnalysis") : t("createProject")}
      </button>
    </>
  );
}
