"use client";

import { useRef } from "react";
import { Moon, Sun, X } from "@/lib/icons";
import { Looks } from "@/components/shared/lib/looks";
import type { Look } from "@/lib/theme";
import { SettingsPlace } from "../lib/settings-place";
import { Choices } from "./components/Choices";
import { LanguageList } from "./components/LanguageList";
import { ScreenHalf } from "./components/ScreenHalf";
import { SettingRow } from "./components/SettingRow";
import { useThemeChoice } from "./lib/use-theme-choice";
import type { ThemeChoice } from "@/types/theme-choice";
import { useI18n } from "#i18n";

/**
 * The settings of this browser: the language, the look of the UI, light or dark, and whether its lines move. It is
 * outside the frame of the look, so it stays open while the reader tries another one; `SettingsButton` opens it.
 */
export function SettingsDialog(props: ThemeChoice) {
  const { t } = useI18n();
  const { look, mode, moves } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const choose = useThemeChoice(props);
  const isRead = look === "read";
  const looks: ReadonlyArray<{ value: Look; name: string }> = [
    { value: "hero", name: "Hero" },
    { value: "read", name: "Read" },
  ];
  const light = { value: "light", name: t("settings.light"), icon: Sun } as const;
  const modes = [
    light,
    { value: "dark", name: t("settings.dark"), icon: Moon },
    { value: "auto", name: t("settings.auto"), icon: ScreenHalf },
  ] as const;
  const lines = [
    { value: "on", name: t("settings.on") },
    { value: "off", name: t("settings.off") },
  ] as const;

  return (
    <dialog
      ref={dialog}
      id={SettingsPlace.ID}
      aria-label={t("settings.settings")}
      className="m-auto w-[min(600px,calc(100vw-24px))] rounded-card border border-line-strong bg-bg p-0 text-fg backdrop:bg-black/45"
      // Closed by Esc, by its button and by a click outside.
      closedby="any"
    >
      <div className="flex items-center justify-between border-b border-line py-2 pr-3 pl-5">
        <h2 className="text-[15px] font-medium">{t("settings.settings")}</h2>
        <button
          type="button"
          className={Looks.ICON_BUTTON}
          aria-label={t("settings.close")}
          onClick={() => dialog.current?.close()}
        >
          <X aria-hidden />
        </button>
      </div>
      <div className="py-2">
        <SettingRow name={t("page.language")} note={t("settings.note.language")}>
          <LanguageList />
        </SettingRow>
        <SettingRow name={t("settings.theme")} note={isRead ? t("settings.note.read") : t("settings.note.hero")}>
          <Choices
            label={t("settings.theme")}
            options={looks}
            current={look}
            onChoose={(value) => choose({ look: value })}
          />
        </SettingRow>
        <SettingRow
          name={t("settings.appearance")}
          note={isRead ? t("settings.note.readLight") : t(`settings.note.${mode}`)}
        >
          <Choices
            label={t("settings.appearance")}
            options={isRead ? [light] : modes}
            current={isRead ? "light" : mode}
            onChoose={(value) => isRead || choose({ mode: value })}
          />
        </SettingRow>
        {!isRead && (
          <SettingRow name={t("settings.lines")} note={t("settings.note.lines")}>
            <Choices
              label={t("settings.lines")}
              options={lines}
              current={moves ? "on" : "off"}
              onChoose={(value) => choose({ moves: value === "on" })}
            />
          </SettingRow>
        )}
      </div>
      <p className="border-t border-line px-5 py-3 text-[12px] text-faint">{t("settings.saved")}</p>
    </dialog>
  );
}
