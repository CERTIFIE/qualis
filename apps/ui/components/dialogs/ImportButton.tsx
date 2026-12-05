"use client";

import { Folder } from "@/components/icons";
import { useDialogs } from "./context";

export function ImportButton({ primary }: { primary?: boolean }) {
  const { openImport } = useDialogs();

  return (
    <button type="button" className={`btn${primary ? " primary" : ""}`} onClick={openImport} aria-haspopup="dialog" aria-label="Import project">
      <Folder aria-hidden />
      <span>Import project</span>
    </button>
  );
}
