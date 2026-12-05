import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { HeaderNav } from "@/components/header/HeaderNav";
import { HeaderSearch } from "@/components/header/HeaderSearch";
import { SiteHeader } from "@/components/header/SiteHeader";
import { DialogsProvider } from "@/components/dialogs/DialogsProvider";
import { Logo } from "@/components/common/Logo";
import { LocaleSwitch } from "@/components/locale/LocaleSwitch";
import "./globals.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("layout");

  return {
    title: { default: "Qualis", template: "%s · Qualis" },
    description: t("description"),
    icons: { icon: "/logo.svg" },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const t = await getTranslations("layout");

  return (
    <html lang={locale}>
      <body className="min-h-screen">
        <NextIntlClientProvider>
          <DialogsProvider>
            <SiteHeader>
              <div className="hdr-in">
                <Link href="/" className="brand" aria-label={t("home")}>
                  <Logo />
                  <b>Qualis</b>
                </Link>
                <Suspense>
                  <HeaderNav />
                </Suspense>
                <div className="hdr-right">
                  <Suspense>
                    <HeaderSearch />
                  </Suspense>
                  <LocaleSwitch />
                </div>
              </div>
            </SiteHeader>
            <main className="min-h-[calc(100vh-56px-100px)] pb-20">{children}</main>
            <footer className="ft-main">
              <div className="wrap">
                <span className="fbrand">
                  <Logo />
                  Qualis
                </span>
                <span>{t("footer")}</span>
              </div>
            </footer>
          </DialogsProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
