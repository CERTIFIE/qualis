import type { ReactNode } from "react";

/** What a badge says at a glance; its words say it too. */
export type BadgeTone = "ok" | "fail" | "warn" | "faint" | "new";

/** Props of Badge. */
export interface BadgeProps {
  children: ReactNode;
  tone: BadgeTone;
  title?: string | undefined;
  className?: string;
}
