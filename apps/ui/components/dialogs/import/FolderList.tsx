"use client";

import { ChevronLeft, ChevronRight, Folder } from "@/components/icons";
import { FolderBadge } from "./FolderBadge";
import type { ImportState } from "./useImportFolder";

/** The sub-folders of the folder shown, and the way up. */
export function FolderList({ shown, go }: { shown: ImportState["shown"]; go: (path: string) => void }) {
  return (
    <div className="flist" role="list">
      {shown?.parent && (
        <button type="button" className="frow up" onClick={() => go(shown.parent!)}>
          <ChevronLeft aria-hidden />
          <span className="nm">..</span>
        </button>
      )}
      {shown?.entries.map((e) => (
        <button key={e.path} type="button" className="frow" onClick={() => go(e.path)}>
          <Folder aria-hidden />
          <span className="nm">{e.name}</span>
          <FolderBadge entry={e} />
          {e.hasChildren && <ChevronRight aria-hidden className="text-faint" />}
        </button>
      ))}
      {shown && !shown.entries.length && <div className="p-3.5 text-center text-[13px] text-faint">No sub-folders</div>}
      {!shown && <div className="p-3.5 text-center text-[13px] text-faint">Loading…</div>}
    </div>
  );
}
