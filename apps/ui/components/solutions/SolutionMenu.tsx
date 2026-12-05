"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useDialogs } from "@/components/dialogs/context";
import { Copy, Dots, Pencil, Plus, Refresh, Trash } from "@/components/icons";
import { useMenu } from "@/components/menu";
import { json } from "./api";
import { PickProjectsDialog } from "./PickProjectsDialog";
import { RemoveSolutionDialog } from "./RemoveSolutionDialog";
import { RenameSolutionDialog } from "./RenameSolutionDialog";

/** The solution's actions on its dashboard. */
export function SolutionMenu({ id, name, folder, projects }: { id: string; name: string; folder: string | null; projects: number }) {
  const t = useTranslations("solutionMenu");
  const router = useRouter();
  const { notify } = useDialogs();
  const { open, setOpen, wrap, button, run } = useMenu();
  const [dialog, setDialog] = useState<"add" | "rename" | "remove" | null>(null);
  const [newName, setNewName] = useState(name);
  const [busy, setBusy] = useState(false);
  const url = `/api/solutions/${encodeURIComponent(id)}`;

  const rescan = async () => {
    const result = await json<{ status: string; added?: number }>(url, { method: "POST" });

    notify(result.status === "ok" ? (result.added ? t("found", { count: result.added, folder: folder ?? "" }) : t("noneFound", { folder: folder ?? "" })) : t("unreachable", { folder: folder ?? "" }));
    router.refresh();
  };
  const rename = async () => {
    if (!newName.trim()) {
      return;
    }

    setBusy(true);
    await json(url, { method: "PATCH", body: JSON.stringify({ name: newName }) });
    setBusy(false);
    setDialog(null);
    notify(t("renamed", { name: newName.trim() }));
    router.refresh();
  };
  const remove = async () => {
    setBusy(true);
    await json(url, { method: "DELETE" });
    setBusy(false);
    setDialog(null);
    notify(t("removed", { name }));
    router.push("/");
    router.refresh();
  };

  return (
    <div className="menu-wrap" ref={wrap}>
      <button ref={button} type="button" className="btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Dots aria-hidden />
        {t("button")}
      </button>
      {open && (
        <div className="menu" role="menu">
          <button type="button" role="menuitem" onClick={run(() => setDialog("add"))}>
            <Plus aria-hidden />
            {t("add")}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={run(() => {
              setNewName(name);
              setDialog("rename");
            })}
          >
            <Pencil aria-hidden />
            {t("rename.menu")}
          </button>
          {folder && (
            <>
              <button type="button" role="menuitem" onClick={run(rescan)}>
                <Refresh aria-hidden />
                {t("rescan")}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={run(async () => {
                  await navigator.clipboard?.writeText(folder);
                  notify(t("copied", { folder }));
                })}
              >
                <Copy aria-hidden />
                {t("copyPath")}
              </button>
            </>
          )}
          <hr />
          <button type="button" role="menuitem" className="danger" onClick={run(() => setDialog("remove"))}>
            <Trash aria-hidden />
            {t("remove.menu")}
          </button>
        </div>
      )}
      <PickProjectsDialog open={dialog === "add"} onClose={() => setDialog(null)} target={{ id, name }} />
      <RenameSolutionDialog open={dialog === "rename"} onClose={() => setDialog(null)} onRename={() => void rename()} busy={busy} name={name} value={newName} onChange={setNewName} />
      <RemoveSolutionDialog open={dialog === "remove"} onClose={() => setDialog(null)} onRemove={() => void remove()} busy={busy} name={name} folder={folder} projects={projects} />
    </div>
  );
}
