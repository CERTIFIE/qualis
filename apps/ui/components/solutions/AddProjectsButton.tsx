"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Plus } from "@/components/icons";
import { PickProjectsDialog } from "./PickProjectsDialog";

export function AddProjectsButton({ id, name, primary }: { id: string; name: string; primary?: boolean }) {
  const t = useTranslations("solutionMenu");
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" className={`btn sm${primary ? " primary" : ""}`} onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Plus aria-hidden />
        {t("add")}
      </button>
      <PickProjectsDialog open={open} onClose={() => setOpen(false)} target={{ id, name }} />
    </>
  );
}
