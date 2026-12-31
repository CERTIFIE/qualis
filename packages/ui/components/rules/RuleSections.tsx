import type { ActiveRule } from "@qualis/schema";
import Link from "next/link";
import { Looks } from "@/components/shared/lib/looks";
import { CodeExamples } from "@/components/rules/CodeExamples";
import { References } from "@/components/rules/References";
import { RichText } from "@/components/shared/RichText";
import { PanelSection } from "@/components/shared/PanelSection";
import { useI18n } from "#i18n";

/** The rule of the selected issue: what it is, why it matters, how to fix it. */
export function RuleSections({ rule, href }: { rule: ActiveRule; href: string }) {
  const { t } = useI18n();

  return (
    <>
      <PanelSection title={t("term.rule")}>
        <Link className={`${Looks.LINK} text-sm font-medium`} href={href}>
          {rule.name}
        </Link>
        <div className="font-mono no-ligatures mt-0.5 text-xs text-faint">{rule.id}</div>
      </PanelSection>
      <PanelSection title={t("rule.why")}>
        <div className={Looks.PROSE}>
          <RichText text={rule.description} />
          <RichText text={rule.rationale} />
        </div>
      </PanelSection>
      {rule.exceptions && (
        <PanelSection title={t("rule.exceptionsShort")}>
          <div className={Looks.PROSE}>
            <RichText text={rule.exceptions} />
          </div>
        </PanelSection>
      )}
      {rule.noncompliantExample && (
        <PanelSection title={t("rule.howToFix")}>
          <CodeExamples rule={rule} stacked />
        </PanelSection>
      )}
      <PanelSection title={t("rule.references")}>
        <References references={rule.references} />
      </PanelSection>
    </>
  );
}
