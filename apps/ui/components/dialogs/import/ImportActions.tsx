"use client";

import { plural } from "../read-types";
import type { ImportState } from "./useImportFolder";

/** The dialog's primary actions: open what is already imported, or import the folder or a solution. */
export function ImportActions({ state, onClose }: { state: ImportState; onClose: () => void }) {
  const { router, shown, offerSolution, canImport, busy, picked, doImport, doImportSolution, status, name } = state;

  if (shown?.solution) {
    return (
      <button
        type="button"
        className="btn primary"
        onClick={() => {
          onClose();
          router.push(`/s/${encodeURIComponent(shown.solution!.id)}`);
        }}
      >
        Open solution
      </button>
    );
  }

  if (offerSolution) {
    return (
      <>
        {canImport && (
          <button type="button" className="btn" disabled={busy} onClick={() => void doImport()}>
            Import only this project
          </button>
        )}
        <button type="button" className="btn primary" disabled={busy || !picked.size} onClick={() => void doImportSolution()}>
          {busy ? "Importing…" : `Import as solution (${plural(picked.size, "project", "projects")})`}
        </button>
      </>
    );
  }

  if (status?.imported) {
    return (
      <button
        type="button"
        className="btn primary"
        onClick={() => {
          onClose();
          router.push(`/p/${encodeURIComponent(status.imported!.key)}`);
        }}
      >
        Open project
      </button>
    );
  }

  return (
    <button type="button" className="btn primary" disabled={!canImport || busy} onClick={() => void doImport()}>
      {busy ? "Importing…" : status?.linkTo ? `Link folder to ${status.linkTo.name}` : `Import ${name || "folder"}`}
    </button>
  );
}
