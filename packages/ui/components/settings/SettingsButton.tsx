"use client";

import { Looks } from "@/components/shared/lib/looks";
import { Settings } from "@/lib/icons";
import { SettingsPlace } from "./lib/settings-place";
import { useI18n } from "#i18n";

/** Opens the settings. */
export function SettingsButton() {
  const { t } = useI18n();

  return (
    <button
      type="button"
      className={Looks.ICON_BUTTON}
      aria-label={t("settings.settings")}
      aria-haspopup="dialog"
      title={t("settings.settings")}
      onClick={SettingsPlace.open}
    >
      <Settings aria-hidden />
    </button>
  );
}
