"use client";

import { useTranslations } from "next-intl";
import { TriangleAlert } from "@/components/icons";
import { rich } from "@/i18n/rich";
import { translateMessage, type ServerMessage } from "@/i18n/server-message";

/** Why the file is not a Qualis report. */
export function ReadInvalid({ fileName, errors }: { fileName: string | undefined; errors: ServerMessage[] }) {
  const t = useTranslations("dialogs.read");
  const ts = useTranslations("server");

  return (
    <div className="note warn" role="alert">
      <TriangleAlert aria-hidden />
      <span>
        {t.rich("invalid", { name: fileName ?? t("thisFile"), ...rich })}
        <ul className="mono mt-1.5 list-disc pl-4 text-xs break-all">
          {errors.map((e, i) => (
            <li key={i}>{translateMessage(ts, e)}</li>
          ))}
        </ul>
      </span>
    </div>
  );
}
