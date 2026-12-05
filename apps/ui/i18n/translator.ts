import type { useTranslations } from "next-intl";

/** A translator over every message, for helpers that build text outside a component. */
export type Translator = ReturnType<typeof useTranslations<never>>;

/** A translator over one part of the dictionary, as useTranslations("format") returns it. */
export type ScopedTranslator<Namespace extends NonNullable<Parameters<typeof useTranslations>[0]>> = ReturnType<typeof useTranslations<Namespace>>;
