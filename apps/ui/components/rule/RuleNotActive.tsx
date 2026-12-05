import { useTranslations } from "next-intl";
import Link from "next/link";
import { BookOpen } from "@/components/icons";
import { Empty } from "@/components/common/Empty";

/** Message for a rule that did not run in this analysis, with the rules that supersede it. */
export function RuleNotActive({ id, supersededBy, ruleHref }: { id: string; supersededBy: string[]; ruleHref: (id: string) => string }) {
  const t = useTranslations("rule.notActive");

  return (
    <div className="card">
      <Empty icon={BookOpen} title={t("title")}>
        {t.rich("body", { id, code: (chunks) => <code>{chunks}</code> })}
        {supersededBy.length > 0 && (
          <>
            {" "}
            {t("supersededBy")}{" "}
            {supersededBy.map((s, i) => (
              <span key={s}>
                {i > 0 && ", "}
                <Link className="link" href={ruleHref(s)}>
                  {s}
                </Link>
              </span>
            ))}
            .
          </>
        )}
      </Empty>
    </div>
  );
}
