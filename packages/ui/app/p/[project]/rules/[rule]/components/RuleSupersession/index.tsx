import Link from "next/link";
import { Looks } from "@/components/shared/lib/looks";
import { Card } from "@/components/shared/Card";
import { CardBody } from "@/components/shared/CardBody";
import { ArrowLeftRight } from "@/lib/icons";
import { CardHeader } from "@/components/shared/CardHeader";
import type { RuleSupersessionProps } from "./types/rule-supersession-props";
import { useI18n } from "#i18n";

/** The rules a rule replaces while it is enabled, and the rules that replace it. */
export function RuleSupersession({ supersedes, supersededBy, ruleHref }: RuleSupersessionProps) {
  const { t } = useI18n();
  const lists = [
    { title: t("rule.supersedes"), ids: supersedes },
    { title: t("rule.supersededBy"), ids: supersededBy },
  ];

  return (
    <Card>
      <CardHeader
        title={
          <span className="inline-flex items-center gap-1.5">
            <ArrowLeftRight aria-hidden className="size-3.5" strokeWidth={1.75} /> {t("rule.supersession")}
          </span>
        }
      />
      <CardBody className="grid gap-2.5 text-[13px]">
        {lists
          .filter(({ ids }) => ids.length > 0)
          .map(({ title, ids }) => (
            <div key={title}>
              <div className="mb-1 text-xs text-faint">{title}</div>
              {ids.map((id) => (
                <Link
                  key={id}
                  className={`${Looks.LINK} font-mono no-ligatures block text-[12.5px]`}
                  href={ruleHref(id)}
                >
                  {id}
                </Link>
              ))}
            </div>
          ))}
      </CardBody>
    </Card>
  );
}
