"use client";

import { useTranslations } from "next-intl";
import { Dialog } from "@/components/Dialog";
import { Trash } from "@/components/icons";

/** Asks before a solution is removed: its projects stay in Qualis, no folder or file is touched. */
export function RemoveSolutionDialog({ open, onClose, onRemove, busy, name, folder, projects }: { open: boolean; onClose: () => void; onRemove: () => void; busy: boolean; name: string; folder: string | null; projects: number }) {
  const t = useTranslations("solutionMenu.remove");

  return (
    <Dialog
      open={open}
      onClose={onClose}
      eyebrow={t("eyebrow")}
      title={t("title", { name })}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose} data-autofocus>
            {t("cancel")}
          </button>
          <button type="button" className="btn primary danger" disabled={busy} onClick={onRemove}>
            <Trash aria-hidden />
            {t("confirm")}
          </button>
        </>
      }
    >
      <p className="t2 m-0">
        {t("projects", { count: projects })}{" "}
        {folder ? t.rich("untouchedFolder", { folder, mono: (chunks) => <code className="mono">{chunks}</code> }) : t("untouched")}
      </p>
    </Dialog>
  );
}
