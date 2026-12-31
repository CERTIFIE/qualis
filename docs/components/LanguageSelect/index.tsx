import { Languages } from "@qualis/i18n";
import { Globe } from "lucide-react";
import type { LanguageSelectProps } from "./types/language-select-props.ts";

/** Chooses the language of the page: the list of the system over a globe, with every language in its own words. */
export function LanguageSelect({ label, current, className, onChoose }: LanguageSelectProps) {
  return (
    <span
      className={`relative focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-current ${className}`}
      title={label}
    >
      <Globe aria-hidden />
      <select
        className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0"
        aria-label={label}
        value={current}
        onChange={(e) => onChoose(e.target.value)}
      >
        {Languages.ALL.map(({ code, name }) => (
          <option key={code} value={code} lang={code} className="bg-bg text-fg">
            {name}
          </option>
        ))}
      </select>
    </span>
  );
}
