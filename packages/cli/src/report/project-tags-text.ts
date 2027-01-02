import { PROJECT_TAGS, type ProjectTag } from "@qualis/schema";
import { Style } from "../terminal/style.js";

/** What a project or a solution is made of, for the terminal. */
export class ProjectTagsText {
  /** The line under the title of a summary; none when nothing is known. */
  static lines(tags: readonly ProjectTag[] | undefined): string[] {
    return tags && tags.length > 0 ? [Style.dim(`  Made of: ${ProjectTagsText.list(tags)}`)] : [];
  }

  /** The tags of a report, which can come from another version: only those that are known. */
  static list(tags: readonly ProjectTag[] | undefined): string {
    return PROJECT_TAGS.filter((tag) => tags?.includes(tag)).join(", ");
  }
}
