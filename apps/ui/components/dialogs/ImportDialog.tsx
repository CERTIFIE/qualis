"use client";

import { Dialog } from "@/components/Dialog";
import { FolderCrumbs } from "./import/FolderCrumbs";
import { FolderList } from "./import/FolderList";
import { ImportActions } from "./import/ImportActions";
import { ImportNote } from "./import/ImportNote";
import { useImportFolder } from "./import/useImportFolder";

export function ImportDialog({ open, onClose, onSwitch }: { open: boolean; onClose: () => void; onSwitch: () => void }) {
  const state = useImportFolder(open, onClose);
  const { shown, input, setInput, go } = state;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      wide
      eyebrow="Import project"
      title="Choose the project folder"
      description={
        <>
          Qualis reads the analyses in its <code className="mono">.qualis</code> folder and keeps the project: new analyses appear by themselves.
        </>
      }
      footer={
        <>
          <span className="mono mr-auto min-w-0 truncate text-[11.5px] text-faint">{shown?.path ?? ""}</span>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <ImportActions state={state} onClose={onClose} />
        </>
      }
    >
      <div className="imp">
        <div className="text-[12.5px] text-faint">
          The server reads its own disk, starting from <code className="mono">{state.data?.root ?? "…"}</code> (<code className="mono">QUALIS_BROWSE_ROOT</code>). In Docker, mount your projects there, e.g.{" "}
          <code className="mono">-v ~/workspace:/workspace:ro</code>.
        </div>
        <form
          className="pathbar"
          onSubmit={(e) => {
            e.preventDefault();
            go(input);
          }}
        >
          <input className="fsearch" value={input} onChange={(e) => setInput(e.target.value)} aria-label="Folder path" spellCheck={false} autoComplete="off" />
          <button type="submit" className="btn sm">
            Go
          </button>
        </form>
        {shown && <FolderCrumbs shown={shown} go={go} />}
        <FolderList shown={shown} go={go} />
        <ImportNote state={state} />
        <div className="text-[12.5px] text-faint">
          Only have a report.json?{" "}
          <a
            href="#"
            className="link"
            onClick={(e) => {
              e.preventDefault();
              onSwitch();
            }}
          >
            Read analysis
          </a>{" "}
          adds it to Qualis.
        </div>
      </div>
    </Dialog>
  );
}
