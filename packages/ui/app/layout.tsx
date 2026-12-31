import type { Metadata } from "next";
import type { ReactNode } from "react";
import { I18nProvider } from "@/components/I18nProvider";
import { SettingsDialog } from "@/components/settings/SettingsDialog";
import { CurrentTheme } from "@/lib/current-theme";
import { CurrentI18n } from "@/lib/i18n/current-i18n";
import { Layouts } from "@/lib/layouts/layouts";
import "./globals.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await CurrentI18n.read();

  return {
    title: { default: "Qualis", template: "%s · Qualis" },
    description: t("app.description"),
    icons: { icon: "/logo.svg" },
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { look, mode, moves } = await CurrentTheme.read();
  const { language, dictionary } = await CurrentI18n.read();
  const { Frame } = await Layouts.current();

  return (
    <html lang={language.code} dir={language.direction} data-look={look} data-mode={look === "read" ? "light" : mode}>
      <body className="min-h-screen">
        <I18nProvider language={language.code} dictionary={dictionary}>
          <Frame theme={{ look, mode, moves }}>{children}</Frame>
          <SettingsDialog look={look} mode={mode} moves={moves} />
        </I18nProvider>
      </body>
    </html>
  );
}
