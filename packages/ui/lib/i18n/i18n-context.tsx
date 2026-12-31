"use client";

import { createContext } from "react";
import type { I18n } from "./i18n";

/** The language of the page, for the components of the browser; `I18nProvider` gives it. */
export const I18nContext = createContext<I18n | null>(null);
