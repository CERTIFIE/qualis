import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { LanguageChoice } from "@/components/header/LanguageChoice";
import { HeaderSearch } from "@/components/header/HeaderSearch";
import { SettingsButton } from "@/components/settings/SettingsButton";
import { Workspace } from "@/lib/workspace";
import type { ThemeChoice } from "@/types/theme-choice";
import { BandLines } from "../BandLines";
import { HeroMark } from "../HeroMark";
import { Rail } from "./components/Rail";
import { Shell } from "./components/Shell";
import { CurrentI18n } from "@/lib/i18n/current-i18n";

/** The frame of the hero look: a bar on top, the way to every page on the side, a band of lines behind the page. */
export async function HeroFrame({ theme, children }: { theme: ThemeChoice; children: ReactNode }) {
  const { t } = await CurrentI18n.read();
  const { projects, solutions } = await Workspace.store().scan();

  return (
    <Shell
      bar={
        <>
          <Link
            href="/"
            aria-label={t("page.home")}
            className="flex h-full w-[200px] flex-none items-center gap-[11px] border-r border-line px-3.5 phone:w-auto phone:border-r-0"
          >
            <HeroMark className="size-8 rounded-lg" />
            <b className="text-[17px] font-semibold tracking-[-0.01em]">qualis</b>
          </Link>
          <div className="flex flex-1 justify-end">
            <Suspense>
              <HeaderSearch />
            </Suspense>
          </div>
        </>
      }
      settings={
        <div className="flex flex-none items-center">
          <LanguageChoice />
          <SettingsButton />
        </div>
      }
      rail={
        <Suspense>
          <Rail
            projects={projects.map(({ key, name, analyses: [latest], evidence }) => ({
              key,
              name,
              issues: latest?.issues ?? null,
              hasDependencies: latest?.hasDependencies ?? false,
              hasEnvironment: latest?.hasEnvironment ?? false,
              evidence: evidence.length,
            }))}
            solutions={solutions.map(({ id, name }) => ({ id, name }))}
          />
        </Suspense>
      }
      band={<BandLines {...theme} />}
    >
      {children}
    </Shell>
  );
}
