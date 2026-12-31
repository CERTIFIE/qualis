import Link from "next/link";
import { Looks } from "@/components/shared/lib/looks";
import { Card } from "@/components/shared/Card";
import { PageWidth } from "@/components/shared/PageWidth";
import { SearchX } from "@/lib/icons";
import { Empty } from "@/components/shared/Empty";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";

export default function NotFound() {
  const { t } = useI18n();

  return (
    <PageWidth className="pt-10 phone:pt-0">
      <Card>
        <Empty icon={SearchX} title={t("error.notFound")}>
          <Rich
            message="error.notInFolder"
            tags={{
              link: (text) => (
                <Link className={Looks.LINK} href="/">
                  {text}
                </Link>
              ),
            }}
          />
        </Empty>
      </Card>
    </PageWidth>
  );
}
