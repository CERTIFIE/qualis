"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Folders } from "@/components/icons";
import { PickProjectsDialog } from "./PickProjectsDialog";

export function NewSolutionButton() {
  const t = useTranslations("solutions.pick");
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Folders aria-hidden />
        {t("eyebrowNew")}
      </button>
      <PickProjectsDialog open={open} onClose={() => setOpen(false)} target={null} />
    </>
  );
}
