/** The forms of a text by plural category (`Intl.PluralRules`); `other` stands in for those that are not there. */
export interface PluralForms {
  readonly zero?: string;
  readonly one?: string;
  readonly two?: string;
  readonly few?: string;
  readonly many?: string;
  readonly other: string;
}

/**
 * A text of a dictionary: with `{name}` where a parameter goes and `<name>…</name>` around a part the page draws in its
 * own way (a link, code). One that depends on the parameter `count` has a form for each plural category of its language.
 */
export type Message = string | PluralForms;
