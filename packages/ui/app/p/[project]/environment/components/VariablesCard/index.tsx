import { Card } from "@/components/shared/Card";
import { CardHeader } from "@/components/shared/CardHeader";
import { CopyButton } from "@/components/shared/CopyButton";
import { Empty } from "@/components/shared/Empty";
import { Looks } from "@/components/shared/lib/looks";
import { Variable } from "@/lib/icons";
import { VariableTable } from "./components/VariableTable";
import type { VariablesCardProps } from "./types/variables-card-props";
import { useI18n } from "#i18n";

/** The variables to set before a deploy: the ones without a default first. */
export function VariablesCard({ variables, loaded }: VariablesCardProps) {
  const { t } = useI18n();

  if (variables.length === 0) {
    return (
      <Card>
        <Empty icon={Variable} title={t("environment.none")}>
          {t("environment.noneHelp")}
        </Empty>
      </Card>
    );
  }

  const added = variables.filter((v) => v.isNew).length;
  const sorted = [...variables.filter((v) => !v.hasDefault), ...variables.filter((v) => v.hasDefault)];
  const count = t("environment.count", { count: variables.length });

  return (
    <Card>
      <CardHeader
        title={added > 0 ? `${count} · ${t("environment.added", { count: added })}` : count}
        subtitle={t("environment.makeSure")}
        action={
          <CopyButton
            className={Looks.BUTTON_SMALL}
            label={t("environment.copy")}
            text={sorted.map(({ name }) => `${name}=\n`).join("")}
          />
        }
      />
      <VariableTable variables={sorted} loaded={loaded} />
    </Card>
  );
}
