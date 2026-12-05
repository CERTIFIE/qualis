"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "@/components/Dialog";
import { useDialogs } from "@/components/dialogs/context";
import { Folders, Plus } from "@/components/icons";
import { plural, json } from "./api";
import type { SolutionItem } from "./api";

/** Move to solution: an existing solution or a new one. */
export function MoveToSolutionDialog({ open, onClose, projectKey, name, current }: { open: boolean; onClose: () => void; projectKey: string; name: string; current: string | null }) {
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

    notify(result.status === "ok" ? `${name} moved to ${target}.` : `${name} could not be moved.`);
    router.refresh();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      eyebrow="Project"
      title={`Move ${name} to a solution`}
      description="A project belongs to at most one solution. Its analyses and folder do not change."
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn primary" disabled={busy || !choice || (choice === "__new" && !newName.trim())} onClick={() => void submit()}>
            Move
          </button>
        </>
      }
    >
      <div className="flist" role="radiogroup" aria-label="Solution">
        {solutions === null && <div className="p-3.5 text-center text-[13px] text-faint">Loading…</div>}
        {solutions?.map((s) => (
          <label key={s.id} className="frow pick">
            <input type="radio" name="move-to" checked={choice === s.id} disabled={s.id === current} onChange={() => setChoice(s.id)} />
            <Folders aria-hidden />
            <span className="nm sans">{s.name}</span>
            <span className="pick-name">{plural(s.projects.length, "project", "projects")}</span>
            {s.id === current && <span className="badge b-new">Current</span>}
          </label>
        ))}
        <label className="frow pick">
          <input type="radio" name="move-to" checked={choice === "__new"} onChange={() => setChoice("__new")} />
          <Plus aria-hidden />
          <span className="nm sans">New solution</span>
          <input
            className="fsearch m-0 max-w-[220px]"
            placeholder="Name"
            value={newName}
            disabled={choice !== "__new"}
            onChange={(e) => setNewName(e.target.value)}
            aria-label="Name of the new solution"
          />
        </label>
      </div>
    </Dialog>
  );
}
