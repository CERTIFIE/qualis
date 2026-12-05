import type { Locale } from "../locales";
import { en } from "./en";
import { it } from "./it";

export type Messages = typeof en;

/** Every dictionary of the UI, by language. The Italian one must have the same keys as the English one. */
export const messages: Record<Locale, Messages> = { en, it };
