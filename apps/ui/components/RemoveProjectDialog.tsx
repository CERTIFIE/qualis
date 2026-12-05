"use client";

import { useTranslations } from "next-intl";
import { Dialog } from "./Dialog";
import { Trash } from "./icons";
import { rich } from "@/i18n/rich";

/** Asks before Qualis forgets a project: the folder is not touched, uploaded analyses are deleted. */
export function RemoveProjectDialog({ open, onClose, onRemove, busy, name, folder, uploads }: { open: boolean; onClose: () => void; onRemove: () => void; busy: boolean; name: string; folder: string | null; uploads: number }) {
  const t = useTranslations("projectMenu.remove");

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
        {folder
          ? t.rich("folder", { name, folder, uploads, ...rich, mono: (chunks) => <code className="mono">{chunks}</code> })
          : t.rich("uploaded", { name, uploads, ...rich })}
      </p>
    </Dialog>
  );
}
