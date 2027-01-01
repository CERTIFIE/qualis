import { Badge } from "@/components/shared/Badge";
import { DataTable } from "@/components/shared/DataTable";
import { PlaceLink } from "../../PlaceLink";
import type { VariablesCardProps } from "../types/variables-card-props";
import { useI18n } from "#i18n";

export function VariableTable({ variables, loaded }: VariablesCardProps) {
  const { t } = useI18n();

  return (
    <DataTable>
      <thead>
        <tr>
          <th>{t("environment.variable")}</th>
          <th>{t("environment.default")}</th>
          <th>{t("environment.where")}</th>
        </tr>
      </thead>
      <tbody>
        {variables.map(({ name, hasDefault, isNew, references }) => (
          <tr key={name}>
            <td className="align-top">
              <span className="flex items-center gap-2">
                <b className="font-mono no-ligatures text-[12.5px]">{name}</b>
                {isNew && <Badge tone="new">{t("environment.new")}</Badge>}
              </span>
            </td>
            <td className="align-top">
              <Badge tone={hasDefault ? "faint" : "warn"}>
                {hasDefault ? t("environment.inCode") : t("environment.noDefault")}
              </Badge>
            </td>
            <td className="align-top font-mono no-ligatures text-xs">
              {references.map((place) => (
                <div key={`${place.path}:${place.line}`}>
                  <PlaceLink place={place} loaded={loaded} />
                </div>
              ))}
            </td>
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}
