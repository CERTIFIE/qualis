import type { Issue } from "@qualis/schema";
import { type RangeMark } from "@/lib/highlight";

export function rangesOn(line: number, issues: Issue[]): RangeMark[] {
  return issues
    .filter((i) => line >= i.range.startLine && line <= i.range.endLine)
    .map((i) => ({
      start: line === i.range.startLine ? i.range.startColumn - 1 : 0,
      end: line === i.range.endLine ? i.range.endColumn - 1 : Number.MAX_SAFE_INTEGER,
      cls: i.type === "security-hotspot" ? "hot" : i.type === "code-smell" ? "smell" : "",
    }));
}
