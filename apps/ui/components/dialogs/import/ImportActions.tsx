"use client";

import { useTranslations } from "next-intl";
import type { ImportState } from "./useImportFolder";

/** The dialog's primary actions: open what is already imported, or import the folder or a solution. */
export function ImportActions({ state, onClose }: { state: ImportState; onClose: () => void }) {
  const t = useTranslations("dialogs.import");
  const { router, shown, offerSolution, canImport, busy, picked, doImport, doImportSolution, status, name } = state;

  if (shown?.solution) {
    return (
      <button
        type="button"
        className="btn primary"
        onClick={() => {
          onClose();
          router.push(`/s/${encodeURIComponent(shown.solution!.id)}`);
        }}
      >
        {t("openSolution")}
      </button>
    );
  }

  if (offerSolution) {
    return (
      <>
        {canImport && (
          <button type="button" className="btn" disabled={busy} onClick={() => void doImport()}>
            {t("onlyThis")}
          </button>
        )}
        <button type="button" className="btn primary" disabled={busy || !picked.size} onClick={() => void doImportSolution()}>
          {busy ? t("importing") : t("asSolution", { count: picked.size })}
        </button>
      </>
    );
  }

  if (status?.imported) {
    return (
      <button
        type="button"
        className="btn primary"
        onClick={() => {
          onClose();
          router.push(`/p/${encodeURIComponent(status.imported!.key)}`);
        }}
      >
        {t("openProject")}
      </button>
    );
  }

  return (
    <button type="button" className="btn primary" disabled={!canImport || busy} onClick={() => void doImport()}>
      {busy ? t("importing") : status?.linkTo ? t("linkTo", { name: status.linkTo.name }) : name ? t("importName", { name }) : t("importFolder")}
    </button>
  );
}
