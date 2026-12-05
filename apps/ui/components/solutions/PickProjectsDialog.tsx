"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "@/components/Dialog";
import { useDialogs } from "@/components/dialogs/context";
import { Layers } from "@/components/icons";
import { json } from "./api";
import type { ProjectItem } from "./api";

/** New solution (`target` null) or Add projects to an existing solution: pick registered projects. */
export function PickProjectsDialog({ open, onClose, target }: { open: boolean; onClose: () => void; target: { id: string; name: string } | null }) {
  const t = useTranslations("solutions.pick");
  const router = useRouter();
  const { notify } = useDialogs();
  const [projects, setProjects] = useState<ProjectItem[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    setPicked(new Set());
    setName("");
    setError(null);
    setProjects(null);
    void json<ProjectItem[]>("/api/projects").then(setProjects);
  }, [open]);

  const rows = (projects ?? []).filter((p) => !target || p.solution?.id !== target.id);
  const k = picked.size;
  const submit = async () => {
    if (!target && !name.trim()) {
      setError(t("nameRequired"));

      return;
    }

    setBusy(true);

    if (target) {
      await json(`/api/solutions/${encodeURIComponent(target.id)}`, { method: "PATCH", body: JSON.stringify({ add: [...picked] }) });
      setBusy(false);
      onClose();
      notify(t("added", { count: k, name: target.name }));
      router.refresh();

      return;
    }

    const created = await json<{ id?: string; name?: string }>("/api/solutions", { method: "POST", body: JSON.stringify({ name, projects: [...picked] }) });

    setBusy(false);

    if (!created.id) {
      setError(t("failed"));

      return;
    }

    onClose();
    notify(t("created", { name: created.name ?? "", count: k }));
    router.push(`/s/${encodeURIComponent(created.id)}`);
    router.refresh();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      wide
      eyebrow={target ? t("eyebrowAdd") : t("eyebrowNew")}
      title={target ? t("titleAdd", { name: target.name }) : t("titleNew")}
      {...(target ? {} : { description: t("description") })}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            {t("cancel")}
          </button>
          <button type="button" className="btn primary" disabled={busy || (!!target && !k)} onClick={() => void submit()}>
            {target ? t("add", { count: k }) : k ? t("createWith", { count: k }) : t("create")}
          </button>
        </>
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {!target && (
          <label className="disc-name">
            <span>{t("name")}</span>
            <input
              className="fsearch"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              placeholder={t("namePlaceholder")}
              spellCheck={false}
              autoComplete="off"
              data-autofocus
              aria-invalid={!!error}
            />
          </label>
        )}
        {error && (
          <div className="note warn" role="alert">
            <span>{error}</span>
          </div>
        )}
        <div className="flist" role="group" aria-label={t("label")}>
          {projects === null && <div className="p-3.5 text-center text-[13px] text-faint">{t("loading")}</div>}
          {projects !== null && !rows.length && <div className="p-3.5 text-center text-[13px] text-faint">{target ? t("allIn") : t("noProjects")}</div>}
          {rows.map((p) => (
            <label key={p.key} className="frow pick">
              <input
                type="checkbox"
                checked={picked.has(p.key)}
                onChange={(e) => {
                  const next = new Set(picked);

                  if (e.target.checked) {
                    next.add(p.key);
                  } else {
                    next.delete(p.key);
                  }

                  setPicked(next);
                }}
              />
              <Layers aria-hidden />
              <span className="nm sans">{p.name}</span>
              <span className="pick-name mono">{p.key}</span>
              {p.solution && (
                <span className="badge" title={t("oneSolution")}>
                  {t("moves", { name: p.solution.name })}
                </span>
              )}
            </label>
          ))}
        </div>
        <div className="text-[12.5px] text-faint">{t("note")}</div>
      </div>
    </Dialog>
  );
}
