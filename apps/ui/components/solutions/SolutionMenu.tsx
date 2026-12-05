"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "@/components/Dialog";
import { useDialogs } from "@/components/dialogs/context";
import { Copy, Dots, Pencil, Plus, Refresh, Trash } from "@/components/icons";
import { useMenu } from "@/components/menu";
import { plural, json } from "./api";
import { PickProjectsDialog } from "./PickProjectsDialog";

/** The solution's actions on its dashboard. */
export function SolutionMenu({ id, name, folder, projects }: { id: string; name: string; folder: string | null; projects: number }) {
  const router = useRouter();
  const { notify } = useDialogs();
  const { open, setOpen, wrap, button, run } = useMenu();
  const [dialog, setDialog] = useState<"add" | "rename" | "remove" | null>(null);
  const [newName, setNewName] = useState(name);
  const [busy, setBusy] = useState(false);
  const url = `/api/solutions/${encodeURIComponent(id)}`;

  const rescan = async () => {
    const result = await json<{ status: string; added?: number }>(url, { method: "POST" });

    notify(result.status === "ok" ? (result.added ? `Found ${plural(result.added, "new project", "new projects")} in ${folder}.` : `No new projects in ${folder}.`) : `The folder ${folder} is not reachable.`);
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
    notify(`Renamed to ${newName.trim()}.`);
    router.refresh();
  };
  const remove = async () => {
    setBusy(true);
    await json(url, { method: "DELETE" });
    setBusy(false);
    setDialog(null);
    notify(`Removed ${name}; its projects are standalone now.`);
    router.push("/");
    router.refresh();
  };

  return (
    <div className="menu-wrap" ref={wrap}>
      <button ref={button} type="button" className="btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Dots aria-hidden />
        Solution
      </button>
      {open && (
        <div className="menu" role="menu">
          <button type="button" role="menuitem" onClick={run(() => setDialog("add"))}>
            <Plus aria-hidden />
            Add projects…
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
            Rename…
          </button>
          {folder && (
            <>
              <button type="button" role="menuitem" onClick={run(rescan)}>
                <Refresh aria-hidden />
                Look for new projects
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={run(async () => {
                  await navigator.clipboard?.writeText(folder);
                  notify(`Copied ${folder}`);
                })}
              >
                <Copy aria-hidden />
                Copy folder path
              </button>
            </>
          )}
          <hr />
          <button type="button" role="menuitem" className="danger" onClick={run(() => setDialog("remove"))}>
            <Trash aria-hidden />
            Remove solution
          </button>
        </div>
      )}
      <PickProjectsDialog open={dialog === "add"} onClose={() => setDialog(null)} target={{ id, name }} />
      <Dialog
        open={dialog === "rename"}
        onClose={() => setDialog(null)}
        eyebrow="Solution"
        title={`Rename ${name}`}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setDialog(null)}>
              Cancel
            </button>
            <button type="button" className="btn primary" disabled={busy || !newName.trim()} onClick={() => void rename()}>
              Rename
            </button>
          </>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void rename();
          }}
        >
          <label className="disc-name">
            <span>Solution name</span>
            <input className="fsearch" value={newName} onChange={(e) => setNewName(e.target.value)} spellCheck={false} autoComplete="off" data-autofocus />
          </label>
        </form>
      </Dialog>
      <Dialog
        open={dialog === "remove"}
        onClose={() => setDialog(null)}
        eyebrow="Solution"
        title={`Remove the solution ${name}?`}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setDialog(null)} data-autofocus>
              Cancel
            </button>
            <button type="button" className="btn primary danger" disabled={busy} onClick={() => void remove()}>
              <Trash aria-hidden />
              Remove solution
            </button>
          </>
        }
      >
        <p className="t2 m-0">
          {projects === 1 ? "Its project stays in Qualis as a standalone project, with all its analyses." : projects ? `Its ${projects} projects stay in Qualis as standalone projects, with all their analyses.` : "It has no projects."} No folder or file is touched
          {folder && (
            <>
              {" "}
              (<code className="mono">{folder}</code> included)
            </>
          )}
          .
        </p>
      </Dialog>
    </div>
  );
}
