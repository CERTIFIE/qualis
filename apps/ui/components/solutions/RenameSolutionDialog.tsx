"use client";

import { useTranslations } from "next-intl";
import { Dialog } from "@/components/Dialog";

/** The new name of a solution. */
export function RenameSolutionDialog({ open, onClose, onRename, busy, name, value, onChange }: { open: boolean; onClose: () => void; onRename: () => void; busy: boolean; name: string; value: string; onChange: (value: string) => void }) {
  const t = useTranslations("solutionMenu.rename");

  return (
    <Dialog
      open={open}
      onClose={onClose}
      eyebrow={t("eyebrow")}
      title={t("title", { name })}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            {t("cancel")}
          </button>
          <button type="button" className="btn primary" disabled={busy || !value.trim()} onClick={onRename}>
            {t("confirm")}
          </button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onRename();
        }}
      >
        <label className="disc-name">
          <span>{t("name")}</span>
          <input className="fsearch" value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} autoComplete="off" data-autofocus />
        </label>
      </form>
    </Dialog>
  );
}
