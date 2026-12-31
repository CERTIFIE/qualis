/** A language Qualis is translated into. */
export interface Language {
  /** Its BCP 47 tag, as in the `lang` attribute, the addresses and the names of the dictionaries: `it`, `zh-Hans`. */
  readonly code: string;
  /** Its name, in the language itself. */
  readonly name: string;
  /** Which way it is written. */
  readonly direction: "ltr" | "rtl";
  /** The locale of its numbers. */
  readonly numbers: string;
  /** The locale of its dates. */
  readonly dates: string;
}
