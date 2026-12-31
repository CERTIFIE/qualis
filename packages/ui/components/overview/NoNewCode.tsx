import Link from "next/link";
import { Card } from "@/components/shared/Card";
import { Looks } from "@/components/shared/lib/looks";
import { GitBranch } from "@/lib/icons";
import { Empty } from "@/components/shared/Empty";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";

/** The new code of an analysis that has none. */
export function NoNewCode({ overallHref }: { overallHref: string }) {
  const { t } = useI18n();

  return (
    <Card className="grid content-center">
      <Empty icon={GitBranch} title={t("overview.noNewCode")}>
        <Rich message="overview.noNewCodeHint" />
      </Empty>
      <div className="px-5 pb-6 text-center">
        <Link className={Looks.BUTTON_PRIMARY} href={overallHref}>
          {t("overview.showOverall")}
        </Link>
      </div>
    </Card>
  );
}
