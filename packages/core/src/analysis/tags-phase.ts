import { readFile } from "node:fs/promises";
import { stripBom } from "@qualis/plugin-api";
import { PROJECT_TAGS } from "@qualis/schema";
import { FileDiscovery } from "../file-discovery.js";
import { TagFinder } from "../tags/tag-finder.js";
import type { ProjectTags } from "../tags/project-tags.js";
import type { RunContext } from "./run-context.js";

/** Says what the project is made of: as its configuration says, or as its files show. */
export class TagsPhase {
  static async run({ config, baseDir }: RunContext): Promise<ProjectTags> {
    const { tags } = config.project;

    if (tags) {
      return { tags: PROJECT_TAGS.filter((tag) => tags.includes(tag)), files: {} };
    }

    const finder = new TagFinder();
    const isRead = FileDiscovery.matcher([...TagFinder.PATTERNS]);
    // The code of the tests starts servers and opens databases that are not of the project.
    const { files } = await FileDiscovery.discover(baseDir, {
      include: config.include,
      exclude: [...config.exclude, ...config.testSources],
      respectGitignore: config.respectGitignore,
    });

    for (const { path, absolutePath } of files) {
      finder.addName(path);

      if (isRead(path)) {
        finder.addContent(path, stripBom(await readFile(absolutePath, "utf8")));
      }
    }

    return finder.tags();
  }
}
