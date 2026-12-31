import type { ReactNode } from "react";

/** Props of ProjectCardFrame. */
export interface ProjectCardFrameProps {
  children: ReactNode;
  /** A dashed border: there is no analysis to show. */
  isGhost?: boolean;
  /** Under tabs: it does not lift away from them. */
  isStill?: boolean;
  className?: string;
}
