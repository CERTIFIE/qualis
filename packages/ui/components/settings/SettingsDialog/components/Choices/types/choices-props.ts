import type { ComponentType } from "react";
import type { LucideProps } from "lucide-react";

/** Props of Choices. */
export interface ChoicesProps<T extends string> {
  label: string;
  /** An option with an icon shows it instead of its name. */
  options: ReadonlyArray<{ value: T; name: string; icon?: ComponentType<LucideProps> }>;
  current: T;
  onChoose: (value: T) => void;
}
