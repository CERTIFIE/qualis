import type { ProjectTag, Report } from "@qualis/schema";

/** What a project or a solution is made of, and the files that show it when they are known. */
export interface TagChipsProps {
  tags: readonly ProjectTag[];
  files?: Report["project"]["tagFiles"];
}
