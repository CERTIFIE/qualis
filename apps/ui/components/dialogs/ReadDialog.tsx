"use client";

import { useTranslations } from "next-intl";
import { Dialog } from "@/components/Dialog";
import { ReadFooter } from "./read/ReadFooter";
import { ReadInvalid } from "./read/ReadInvalid";
import { ReadPicker } from "./read/ReadPicker";
import { ReadPreview } from "./read/ReadPreview";
import { ReadProgress } from "./read/ReadProgress";
import { useReadUpload } from "./read/useReadUpload";

/** Read analysis: validates a report.json chosen by the user and adds it to its project, or creates the project. */
export function ReadDialog({ open, onClose, onSwitch }: { open: boolean; onClose: () => void; onSwitch: () => void }) {
  const t = useTranslations("dialogs.read");
  const state = useReadUpload(open, onClose);
  const { file, step, preview, check } = state;
  const picker = <ReadPicker onFile={(f) => void check(f)} onSwitch={onSwitch} />;

  return (
    <Dialog open={open} onClose={onClose} eyebrow={t("eyebrow")} title={t("title")} description={t("description")} footer={<ReadFooter state={state} onClose={onClose} />}>
      {step === "checking" || step === "saving" ? (
        <ReadProgress saving={step === "saving"} fileName={file?.name} />
      ) : step === "result" && preview?.status === "invalid" ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3.5">
          <ReadInvalid fileName={file?.name} errors={preview.errors} />
          {picker}
        </div>
      ) : step === "result" && preview && preview.status !== "invalid" ? (
        <ReadPreview preview={preview} fileName={file?.name} />
      ) : (
        picker
      )}
    </Dialog>
  );
}
