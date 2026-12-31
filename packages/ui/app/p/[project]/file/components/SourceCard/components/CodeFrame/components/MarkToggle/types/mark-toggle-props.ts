import type { ReactNode } from "react";

/** Props of MarkToggle. */
export interface MarkToggleProps {
  isOn: boolean;
  onChange: (isOn: boolean) => void;
  children: ReactNode;
}
