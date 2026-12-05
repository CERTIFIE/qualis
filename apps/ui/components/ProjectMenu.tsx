"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useDialogs } from "@/components/dialogs/context";
import { Copy, Dots, FileUpload, Folders, Link2, Refresh, Trash, X } from "./icons";
import { useMenu } from "./menu";
import { RemoveProjectDialog } from "./RemoveProjectDialog";
import { MoveToSolutionDialog } from "@/components/solutions/MoveToSolutionDialog";

/** The project's actions: re-read, copy or link the folder, read an analysis into it, move it between solutions, remove it. */
export function ProjectMenu({ projectKey, name, folder, uploads, solution }: { projectKey: string; name: string; folder: string | null; uploads: number; solution: { id: string; name: string } | null }) {
  const t = useTranslations("projectMenu");
  const router = useRouter();
  const { openImport, openRead, notify } = useDialogs();
  const { open, setOpen, wrap, button, run } = useMenu();
  const [confirm, setConfirm] = useState(false);
  const [move, setMove] = useState(false);
  const [busy, setBusy] = useState(false);

  const reread = async () => {
    const res = await fetch(`/api/projects/${encodeURIComponent(projectKey)}`, { method: "POST" });
    const body = (await res.json()) as { analyses?: number };

    notify(folder ? t("reread", { folder, count: body.analyses ?? 0 }) : t("reloaded", { count: body.analyses ?? 0 }));
    router.refresh();
  };
  const leave = async () => {
    await fetch(`/api/projects/${encodeURIComponent(projectKey)}/solution`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: null }) });
    notify(t("left", { name, solution: solution?.name ?? "" }));
    router.refresh();
  };
  const remove = async () => {
    setBusy(true);
    await fetch(`/api/projects/${encodeURIComponent(projectKey)}`, { method: "DELETE" });
    setBusy(false);
    setConfirm(false);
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
          {folder ? (
            <>
              <button type="button" role="menuitem" onClick={run(reread)}>
                <Refresh aria-hidden />
                {t("rereadNow")}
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
          ) : (
            <button type="button" role="menuitem" onClick={run(openImport)}>
              <Link2 aria-hidden />
              {t("link")}
            </button>
          )}
          <button type="button" role="menuitem" onClick={run(openRead)}>
            <FileUpload aria-hidden />
            {t("read")}
          </button>
          <hr />
          <button type="button" role="menuitem" onClick={run(() => setMove(true))}>
            <Folders aria-hidden />
            {t("move")}
          </button>
          {solution && (
            <button type="button" role="menuitem" onClick={run(leave)}>
              <X aria-hidden />
              {t("leave", { name: solution.name })}
            </button>
          )}
          <hr />
          <button type="button" role="menuitem" className="danger" onClick={run(() => setConfirm(true))}>
            <Trash aria-hidden />
            {t("remove.menu")}
          </button>
        </div>
      )}
      <MoveToSolutionDialog open={move} onClose={() => setMove(false)} projectKey={projectKey} name={name} current={solution?.id ?? null} />
      <RemoveProjectDialog open={confirm} onClose={() => setConfirm(false)} onRemove={() => void remove()} busy={busy} name={name} folder={folder} uploads={uploads} />
    </div>
  );
}
