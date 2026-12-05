"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import type { UploadPreview } from "@/lib/store";
import { useDialogs } from "../context";
import { serverMessage } from "@/i18n/server-message";

export type ReadStep = "pick" | "checking" | "result" | "saving";

export type ReadState = ReturnType<typeof useReadUpload>;

const JSON_HEADERS = { "Content-Type": "application/json" };

/** State of the read dialog: the file chosen, the step, the server's preview of the upload and the actions. */
export function useReadUpload(open: boolean, onClose: () => void) {
  const t = useTranslations("dialogs.read");
  const router = useRouter();
  const { notify } = useDialogs();
  const [file, setFile] = useState<File | null>(null);
  const [step, setStep] = useState<ReadStep>("pick");
  const [preview, setPreview] = useState<UploadPreview | null>(null);

  useEffect(() => {
    if (open) {
      setFile(null);
      setStep("pick");
      setPreview(null);
    }
  }, [open]);

  /** Sends the file for a dry run: the server validates it and says what saving it would do. */
  const check = async (f: File | undefined) => {
    if (!f) {
      return;
    }

    setFile(f);
    setStep("checking");

    try {
      const res = await fetch("/api/uploads?dryRun=1", { method: "POST", headers: JSON_HEADERS, body: f });

      setPreview((await res.json()) as UploadPreview);
    } catch {
      setPreview({ status: "invalid", errors: [serverMessage("uploadFailed")] });
    }

    setStep("result");
  };

  const save = async () => {
    if (!file) {
      return;
    }

    setStep("saving");
    const res = await fetch("/api/uploads", { method: "POST", headers: JSON_HEADERS, body: file });
    const result = (await res.json()) as UploadPreview;

    if (result.status === "adds" || result.status === "creates") {
      onClose();
      notify(result.status === "creates" ? t("created", { name: result.name }) : t("added", { name: result.name }));
      router.push(`/p/${encodeURIComponent(result.key)}`);
      router.refresh();
    } else {
      setPreview(result);
      setStep("result");
    }
  };

  const reset = () => {
    setStep("pick");
    setPreview(null);
  };

  return { router, file, step, preview, check, save, reset };
}
