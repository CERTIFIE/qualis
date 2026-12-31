import Link from "next/link";
import { Looks } from "@/components/shared/lib/looks";
import { Card } from "@/components/shared/Card";
import { PageWidth } from "@/components/shared/PageWidth";
import { BookOpen } from "@/lib/icons";
import { Empty } from "@/components/shared/Empty";
import type { RuleNotActiveProps } from "./types/rule-not-active-props";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";

/** The page of a rule that did not run in this analysis: disabled, or superseded by a rule of another plugin. */
export function RuleNotActive({ id, supersededBy, ruleHref }: RuleNotActiveProps) {
  const { t } = useI18n();

  return (
    <PageWidth>
      <Card>
        <Empty icon={BookOpen} title={t("rule.notActive")}>
          <Rich message="rule.notActiveHint" params={{ id }} />
          {supersededBy.length > 0 && (
            <>
              {" "}
              <Rich
                message="rule.supersededByList"
                tags={{
                  rules: () =>
                    supersededBy.map((s, i) => (
                      <span key={s}>
                        {i > 0 && ", "}
                        <Link className={Looks.LINK} href={ruleHref(s)}>
                          {s}
                        </Link>
                      </span>
                    )),
                }}
              />
            </>
          )}
        </Empty>
      </Card>
    </PageWidth>
  );
}
