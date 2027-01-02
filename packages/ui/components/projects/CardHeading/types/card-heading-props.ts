import type { ReactNode } from "react";
import type { ProjectTag } from "@qualis/schema";

/** Props of CardHeading. */
export interface CardHeadingProps {
  avatar: ReactNode;
  name: ReactNode;
  /** What it is made of. */
  tags?: readonly ProjectTag[] | undefined;
  /** The line under the name. */
  children: ReactNode;
  /** The quality gate. */
  status: ReactNode;
}
