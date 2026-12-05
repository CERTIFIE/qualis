"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "@/components/Dialog";
import { useDialogs } from "@/components/dialogs/context";
import { Folders, Plus } from "@/components/icons";
import { json } from "./api";
import type { SolutionItem } from "./api";

/** Move to solution: an existing solution or a new one. */
export function MoveToSolutionDialog({ open, onClose, projectKey, name, current }: { open: boolean; onClose: () => void; projectKey: string; name: string; current: string | null }) {
  const t = useTranslations("solutions.move");
  const router = useRouter();
  const { notify } = useDialogs();
  const [solutions, setSolutions] = useState<SolutionItem[] | null>(null);
  const [choice, setChoice] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    setChoice(null);
    setNewName("");
    void json<SolutionItem[]>("/api/solutions").then(setSolutions);
  }, [open]);

  const submit = async () => {
    if (!choice || (choice === "__new" && !newName.trim())) {
      return;
    }

    setBusy(true);
    const result = await json<{ status: string; id?: string | null }>(`/api/projects/${encodeURIComponent(projectKey)}/solution`, {
      method: "PUT",
      body: JSON.stringify(choice === "__new" ? { newName } : { id: choice }),
    });

    setBusy(false);
    onClose();
    const target = choice === "__new" ? newName.trim() : solutions?.find((s) => s.id === choice)?.name;

    notify(result.status === "ok" ? t("moved", { name, target: target ?? "" }) : t("failed", { name }));
    router.refresh();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      eyebrow={t("eyebrow")}
      title={t("title", { name })}
      description={t("description")}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            {t("cancel")}
          </button>
          <button type="button" className="btn primary" disabled={busy || !choice || (choice === "__new" && !newName.trim())} onClick={() => void submit()}>
            {t("confirm")}
          </button>
        </>
      }
    >
      <div className="flist" role="radiogroup" aria-label={t("label")}>
        {solutions === null && <div className="p-3.5 text-center text-[13px] text-faint">{t("loading")}</div>}
        {solutions?.map((s) => (
          <label key={s.id} className="frow pick">
            <input type="radio" name="move-to" checked={choice === s.id} disabled={s.id === current} onChange={() => setChoice(s.id)} />
            <Folders aria-hidden />
            <span className="nm sans">{s.name}</span>
            <span className="pick-name">{t("projects", { count: s.projects.length })}</span>
            {s.id === current && <span className="badge b-new">{t("current")}</span>}
          </label>
        ))}
        <label className="frow pick">
          <input type="radio" name="move-to" checked={choice === "__new"} onChange={() => setChoice("__new")} />
          <Plus aria-hidden />
          <span className="nm sans">{t("new")}</span>
          <input
            className="fsearch m-0 max-w-[220px]"
            placeholder={t("name")}
            value={newName}
            disabled={choice !== "__new"}
            onChange={(e) => setNewName(e.target.value)}
            aria-label={t("newName")}
          />
        </label>
      </div>
    </Dialog>
  );
}
