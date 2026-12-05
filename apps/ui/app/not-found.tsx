import Link from "next/link";
import { useTranslations } from "next-intl";
import { SearchX } from "@/components/icons";
import { Empty } from "@/components/common/Empty";

export default function NotFound() {
  const t = useTranslations("layout.notFound");

  return (
    <div className="wrap pt-10">
      <div className="card">
        <Empty icon={SearchX} title={t("title")}>
          {t.rich("body", {
            link: (chunks) => (
              <Link className="link" href="/">
                {chunks}
              </Link>
            ),
          })}
        </Empty>
      </div>
    </div>
  );
}
