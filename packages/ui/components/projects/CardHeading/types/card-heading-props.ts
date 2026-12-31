import type { ReactNode } from "react";

/** Props of CardHeading. */
export interface CardHeadingProps {
  avatar: ReactNode;
  name: ReactNode;
  /** The line under the name. */
  children: ReactNode;
  /** The quality gate. */
  status: ReactNode;
}
