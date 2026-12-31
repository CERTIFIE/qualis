import Link from "next/link";
import { Looks } from "@/components/shared/lib/looks";
import type { IssueStepProps } from "./types/issue-step-props";

/** A button to the previous or the next issue of the file. */
export function IssueStep({ icon: Icon, label, href }: IssueStepProps) {
  if (!href) {
    return (
      <span className={Looks.BUTTON_SMALL} aria-disabled="true">
        <Icon aria-hidden />
      </span>
    );
  }

  return (
    <Link className={Looks.BUTTON_SMALL} href={href} aria-label={label} scroll={false}>
      <Icon aria-hidden />
    </Link>
  );
}
