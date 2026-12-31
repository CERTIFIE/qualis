import type { DependencyReport } from "@qualis/schema";
import { ShieldCheck, TriangleAlert } from "@/lib/icons";
import { Empty } from "@/components/shared/Empty";
import { Advisories } from "@/lib/advisories";
import { useI18n } from "#i18n";

/** Nothing was found: for sure, or only in what the sources answered. */
export function NoVulnerabilities({ dependencies }: { dependencies: DependencyReport }) {
  const { t } = useI18n();

  if (dependencies.sources.some(Advisories.isIncomplete)) {
    return (
      <Empty icon={TriangleAlert} title={t("dependencies.noneInChecked")}>
        {t("dependencies.someUnreachable")}
      </Empty>
    );
  }

  return (
    <Empty icon={ShieldCheck} title={t("dependencies.none")}>
      {t("dependencies.noneOf", { count: dependencies.packages })}
    </Empty>
  );
}
