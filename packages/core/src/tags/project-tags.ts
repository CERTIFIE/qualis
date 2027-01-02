import type { ProjectTag } from "@qualis/schema";

/** What a project is made of, and where it shows. */
export interface ProjectTags {
  tags: ProjectTag[];
  /** The file that shows each tag; none for the tags of the configuration. */
  files: Partial<Record<ProjectTag, string>>;
}
