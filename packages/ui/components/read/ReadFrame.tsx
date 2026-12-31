import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { HeaderNav } from "@/components/header/HeaderNav";
import { HeaderSearch } from "@/components/header/HeaderSearch";
import { LanguageChoice } from "@/components/header/LanguageChoice";
import { SiteHeader } from "@/components/header/SiteHeader";
import { SettingsButton } from "@/components/settings/SettingsButton";
import { PageWidth } from "@/components/shared/PageWidth";
import { QualisLogo } from "@docs/components/QualisLogo.tsx";
import { useI18n } from "#i18n";

/** The frame of the read look: a bar on top, one column of content and a footer. */
export function ReadFrame({ children }: { children: ReactNode }) {
  const { t } = useI18n();

  return (
    <>
      <SiteHeader>
        <Link
          href="/"
          className="flex flex-none items-center gap-2 [&_svg]:size-6 [&_svg]:text-accent"
          aria-label={t("page.home")}
        >
          <QualisLogo />
          <b className="font-mono text-[14px] font-medium tracking-[0.12em] uppercase">Qualis</b>
        </Link>
        <Suspense>
          <HeaderNav />
        </Suspense>
        <div className="ml-auto flex flex-1 items-center justify-end gap-2">
          <Suspense>
            <HeaderSearch />
          </Suspense>
          <div className="flex flex-none items-center">
            <LanguageChoice />
            <SettingsButton />
          </div>
        </div>
      </SiteHeader>
      <main className="min-h-[calc(100vh-56px-100px)] pb-20">{children}</main>
      <footer className="border-t border-line">
        <PageWidth className="flex flex-wrap items-center justify-between gap-4 py-[22px] text-[12.5px] text-faint phone:py-0">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] tracking-widest text-muted uppercase [&_svg]:size-4 [&_svg]:text-accent">
            <QualisLogo />
            Qualis
          </span>
          <span>{t("page.footer")}</span>
        </PageWidth>
      </footer>
    </>
  );
}
