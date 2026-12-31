import type { Issue } from "@qualis/schema";
import { SafeText } from "../terminal/safe-text.js";
import { Style } from "../terminal/style.js";

/** The issues of a report, one per line, compiler style. */
export class IssueLines {
  /** The lines of the issues; `folder` prefixes their paths (the project's folder in a solution). */
  static text(issues: readonly Issue[], folder?: string): string {
    return issues.map((issue) => IssueLines.line(issue, folder)).join("\n");
  }

  private static line(issue: Issue, folder: string | undefined): string {
    const file = SafeText.line(folder === undefined ? issue.path : `${folder}/${issue.path}`);
    const { startLine, startColumn } = issue.range;
    const rule = Style.dim(SafeText.line(issue.ruleId));

    return `${file}:${startLine}:${startColumn}  ${issue.severity.padEnd(8)} ${SafeText.line(issue.message)}  ${rule}`;
  }
}
