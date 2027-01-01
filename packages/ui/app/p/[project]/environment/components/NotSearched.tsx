import { Card } from "@/components/shared/Card";
import { Empty } from "@/components/shared/Empty";
import { Variable } from "@/lib/icons";
import { useI18n } from "#i18n";

/** The report comes from a version that did not look for the environment variables. */
export function NotSearched() {
  const { t } = useI18n();

  return (
    <Card>
      <Empty icon={Variable} title={t("environment.notSearched")}>
        {t("environment.olderReport")}
      </Empty>
    </Card>
  );
}
