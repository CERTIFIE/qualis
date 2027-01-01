import { Languages } from "@qualis/i18n";
import { useLanguageChoice } from "@/lib/i18n/use-language-choice";
import { useI18n } from "#i18n";

/** The languages of Qualis, each in its own words, with the one of the page chosen. */
export function LanguageList() {
  const { t, language } = useI18n();
  const choose = useLanguageChoice();

  return (
    <select
      aria-label={t("page.language")}
      value={language.code}
      className="h-9 rounded-md border border-line-strong bg-bg px-2.5 text-[13px] text-fg phone:h-11"
      onChange={(e) => choose(e.target.value)}
    >
      {Languages.ALL.map(({ code, name }) => (
        <option key={code} value={code} lang={code}>
          {name}
        </option>
      ))}
    </select>
  );
}
