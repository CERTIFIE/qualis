"use client";

import { FileUpload } from "@/components/icons";
import { useDialogs } from "@/components/dialogs/context";

export function ReadButton({ primary }: { primary?: boolean }) {
  const { openRead } = useDialogs();

  return (
    <button type="button" className={`btn${primary ? " primary" : ""}`} onClick={openRead} aria-haspopup="dialog" aria-label="Read analysis">
      <FileUpload aria-hidden />
      <span>Read analysis</span>
    </button>
  );
}
