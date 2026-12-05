import Link from "next/link";
import { useTranslations } from "next-intl";
import { CircleCheck, CircleMinus, CircleX } from "@/components/icons";
import { HeaderField } from "./HeaderField";

export function GatePill({ status, href }: { status: "passed" | "failed" | null; href?: string }) {
  const t = useTranslations("common.gate");
  const cls = status === "passed" ? "ok" : status === "failed" ? "fail" : "none";
  const Icon = status === "passed" ? CircleCheck : status === "failed" ? CircleX : CircleMinus;
  const body = (
    <>
      <Icon aria-hidden strokeWidth={1.75} />
      {status === "passed" ? t("passed") : status === "failed" ? t("failed") : t("noAnalysis")}
    </>
  );

  return (
    <HeaderField label={t("label")}>
      {href ? (
        <Link href={href} className={`gate ${cls}`}>
          {body}
        </Link>
      ) : (
        <span className={`gate ${cls}`}>{body}</span>
      )}
    </HeaderField>
  );
}
