import Link from "next/link";
import { Looks } from "@/components/shared/lib/looks";
import { Card } from "@/components/shared/Card";
import { SearchX } from "@/lib/icons";
import { Empty } from "@/components/shared/Empty";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";

export default function DocsNotFound() {
  const { t } = useI18n();

  return (
    <Card>
      <Empty icon={SearchX} title={t("docs.notFound")}>
        <Rich
          message="docs.notInDocs"
          tags={{
            link: (text) => (
              <Link className={Looks.LINK} href="/docs">
                {text}
              </Link>
            ),
          }}
        />
      </Empty>
    </Card>
  );
}
