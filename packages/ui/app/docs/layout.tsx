import type { ReactNode } from "react";
import { Card } from "@/components/shared/Card";
import { PageWidth } from "@/components/shared/PageWidth";
import { DocsAppHost } from "@/components/DocsAppHost";
import { DocsAppSidebar } from "@/components/DocsAppSidebar";
import { BookOff } from "@/lib/icons";
import { Empty } from "@/components/shared/Empty";
import { DocsData } from "@/lib/docs-data";
import { DocsDictionaries } from "@/lib/docs-dictionaries";
import { CurrentI18n } from "@/lib/i18n/current-i18n";
import { Rich } from "@/components/shared/Rich";

/** The documentation inside the app: its sidebar next to the page (and the page's index). */
export default async function DocsLayout({ children }: { children: ReactNode }) {
  const { t, language } = await CurrentI18n.read();
  const nav = await DocsData.nav(language);

  if (!nav) {
    return (
      <PageWidth className="pt-10 phone:pt-0">
        <Card>
          <Empty icon={BookOff} title={t("docs.notBuilt")}>
            <Rich message="docs.build" />
          </Empty>
        </Card>
      </PageWidth>
    );
  }

  return (
    <DocsAppHost siteUrl={nav.siteUrl} texts={await DocsDictionaries.of(language)}>
      <div data-slot="docs">
        <PageWidth className="grid grid-cols-[236px_minmax(0,1fr)] items-start gap-10 pt-7 pb-10 docs-narrow:grid-cols-1 docs-narrow:gap-5 docs-narrow:pt-5 phone:py-0">
          <DocsAppSidebar nav={nav} />
          <div className="min-w-0">{children}</div>
        </PageWidth>
      </div>
    </DocsAppHost>
  );
}
