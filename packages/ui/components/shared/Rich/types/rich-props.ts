import type { MessageParameters } from "@qualis/i18n";
import type { ReactNode } from "react";
import type { UiKey } from "@/lib/i18n/i18n";

export interface RichProps {
  message: UiKey;
  params?: MessageParameters;
  /** What draws the text of each tag; `b`, `i` and `code` are drawn as such without it. */
  tags?: Readonly<Record<string, (text: string) => ReactNode>>;
}
