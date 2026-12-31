import { Card } from "@/components/shared/Card";
import { Package } from "@/lib/icons";
import { Empty } from "@/components/shared/Empty";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";

/** The analysis did not check the dependencies. */
export function NotChecked() {
  const { t } = useI18n();

  return (
    <Card>
      <Empty icon={Package} title={t("dependencies.notRun")}>
        <Rich
          message="dependencies.disabled"
          tags={{ code: (text) => <span className="font-mono no-ligatures">{text}</span> }}
        />
      </Empty>
    </Card>
  );
}
