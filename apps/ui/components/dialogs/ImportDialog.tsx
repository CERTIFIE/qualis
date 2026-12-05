"use client";

import { useTranslations } from "next-intl";
import { Dialog } from "@/components/Dialog";
import { rich } from "@/i18n/rich";
import { FolderCrumbs } from "./import/FolderCrumbs";
import { FolderList } from "./import/FolderList";
import { ImportActions } from "./import/ImportActions";
import { ImportNote } from "./import/ImportNote";
import { useImportFolder } from "./import/useImportFolder";

export function ImportDialog({ open, onClose, onSwitch }: { open: boolean; onClose: () => void; onSwitch: () => void }) {
  const t = useTranslations("dialogs.import");
  const state = useImportFolder(open, onClose);
  const { shown, input, setInput, go } = state;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      wide
      eyebrow={t("eyebrow")}
      title={t("title")}
      description={<>{t.rich("description", rich)}</>}
      footer={
        <>
          <span className="mono mr-auto min-w-0 truncate text-[11.5px] text-faint">{shown?.path ?? ""}</span>
          <button type="button" className="btn" onClick={onClose}>
            {t("cancel")}
          </button>
          <ImportActions state={state} onClose={onClose} />
        </>
      }
    >
      <div className="imp">
        <div className="text-[12.5px] text-faint">
          {t.rich("root", { root: state.data?.root ?? "…", ...rich })}
        </div>
        <form
          className="pathbar"
          onSubmit={(e) => {
            e.preventDefault();
            go(input);
          }}
        >
          <input className="fsearch" value={input} onChange={(e) => setInput(e.target.value)} aria-label={t("path")} spellCheck={false} autoComplete="off" />
          <button type="submit" className="btn sm">
            {t("go")}
          </button>
        </form>
        {shown && <FolderCrumbs shown={shown} go={go} />}
        <FolderList shown={shown} go={go} />
        <ImportNote state={state} />
        <div className="text-[12.5px] text-faint">
          {t.rich("switch", {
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
    </Dialog>
  );
}
