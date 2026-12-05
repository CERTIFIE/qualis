import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { DocsSidebar } from "@/components/docs/DocsSidebar";
import { BookOff } from "@/components/icons";
import { Empty } from "@/components/common/Empty";
import { rich } from "@/i18n/rich";
import { docsNav } from "@/lib/docs";

/** The documentation inside the app: its sidebar next to the page (and the page's index). */
export default async function DocsLayout({ children }: { children: ReactNode }) {
  const nav = await docsNav();

  if (!nav) {
    const t = await getTranslations("docs");

    return (
      <div className="wrap pt-10">
        <div className="card">
          <Empty icon={BookOff} title={t("notBuiltTitle")}>
            {t.rich("notBuilt", rich)}
          </Empty>
        </div>
      </div>
    );
  }

  return (
    <div className="wrap docs">
      <DocsSidebar nav={nav} />
      <div className="docs-main">{children}</div>
    </div>
  );
}
