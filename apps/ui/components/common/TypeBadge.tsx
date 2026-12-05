import type { IssueType } from "@qualis/schema";
import { useTranslations } from "next-intl";

export function TypeBadge({ type }: { type: IssueType }) {
  const t = useTranslations("vocab.type");

  return <span className={`tb tb-${type}`}>{t(`${type}.badge`)}</span>;
}
