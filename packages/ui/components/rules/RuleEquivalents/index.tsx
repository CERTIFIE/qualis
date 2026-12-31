import { Card } from "@/components/shared/Card";
import { CardBody } from "@/components/shared/CardBody";
import { CardHeader } from "@/components/shared/CardHeader";
import type { RuleEquivalentsProps } from "./types/rule-equivalents-props";
import { useI18n } from "#i18n";
import type { I18n } from "@/lib/i18n/i18n";

/** How the rule page names a linter of `equivalents`. */
function linterLabel(linter: string, { t }: I18n): string {
  switch (linter) {
    case "eslint":
      return "ESLint, Oxlint";
    case "dotnet":
      return t("rule.dotnetAnalyzers");
    default:
      return linter;
  }
}

/** The rules of other linters that detect the same problem: when the project configures them, they decide. */
export function RuleEquivalents({ equivalents }: RuleEquivalentsProps) {
  const i18n = useI18n();
  const { t } = i18n;

  return (
    <Card>
      <CardHeader title={t("rule.equivalents")} subtitle={t("rule.equivalentsHint")} />
      <CardBody className="grid gap-2.5 text-[13px]">
        {Object.entries(equivalents).map(([linter, names]) => (
          <div key={linter}>
            <div className="mb-1 text-xs text-faint">{linterLabel(linter, i18n)}</div>
            {names.map((name) => (
              <span key={name} className="font-mono no-ligatures block text-[12.5px]">
                {name}
              </span>
            ))}
          </div>
        ))}
      </CardBody>
    </Card>
  );
}
