"use client";

import { useState } from "react";
import { Folders } from "@/components/icons";
import { PickProjectsDialog } from "./PickProjectsDialog";

export function NewSolutionButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Folders aria-hidden />
        New solution
      </button>
      <PickProjectsDialog open={open} onClose={() => setOpen(false)} target={null} />
    </>
  );
}
