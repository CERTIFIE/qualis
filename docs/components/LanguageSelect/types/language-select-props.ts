/** Props of LanguageSelect. */
export interface LanguageSelectProps {
  /** What a screen reader calls it. */
  label: string;
  /** The code of the language of the page. */
  current: string;
  /** The look of the button. */
  className: string;
  onChoose: (code: string) => void;
}
