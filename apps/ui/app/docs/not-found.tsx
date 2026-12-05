import { useTranslations } from "next-intl";
import Link from "next/link";
import { SearchX } from "@/components/icons";
import { Empty } from "@/components/common/Empty";

export default function DocsNotFound() {
  const t = useTranslations("docs");

  return (
    <div className="card">
      <Empty icon={SearchX} title={t("notFoundTitle")}>
        {t.rich("notFound", {
          link: (chunks) => (
            <Link className="link" href="/docs">
              {chunks}
            </Link>
          ),
        })}
      </Empty>
    </div>
  );
}
