import type { ReactNode } from "react";

/** Props of CardHeader. */
export interface CardHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  /** The documentation of the card's concept, as a "?" after the title. */
  docs?: { href: string; label: string };
}
