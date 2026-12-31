import type { Icon } from "@/lib/icons";

/** Props of IssueStep. */
export interface IssueStepProps {
  icon: Icon;
  label: string;
  /** Undefined when there is no issue that way. */
  href: string | undefined;
}
