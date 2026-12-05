"use client";

import { useLocale, useTranslations } from "next-intl";
import { GitBranch } from "@/components/icons";
import { rich } from "@/i18n/rich";
import { fDate } from "@/lib/format";
import type { UploadPreview } from "@/lib/store";
import { Banner } from "../Banner";
import { ReadOutcome } from "./ReadOutcome";

/** A valid report: its project, analysis and gate, then what saving it does. */
export function ReadPreview({ preview, fileName }: { preview: Exclude<UploadPreview, { status: "invalid" }>; fileName: string | undefined }) {
  const t = useTranslations("dialogs.read");
  const locale = useLocale();

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3.5">
      <Banner ok>{t.rich("valid", { name: fileName ?? "report.json", ...rich })}</Banner>
      <dl className="kv narrow">
        <div>
          <dt>{t("project")}</dt>
          <dd>
            {preview.name} <span className="mono text-faint">{preview.key}</span>
          </dd>
        </div>
        <div>
          <dt>{t("analysis")}</dt>
          <dd className="inline-flex flex-wrap items-center gap-1.5">
            {fDate(preview.finishedAt, locale)}
            {preview.branch && (
              <>
                {" · "}
                <GitBranch aria-hidden className="size-3.5" /> {preview.branch}
              </>
            )}
          </dd>
        </div>
        <div>
          <dt>{t("gate")}</dt>
          <dd>
            <span className={`badge ${preview.gate === "passed" ? "b-ok" : "b-fail"}`}>{preview.gate === "passed" ? t("passed") : t("failed")}</span>
          </dd>
        </div>
      </dl>
      <ReadOutcome preview={preview} />
    </div>
  );
}
