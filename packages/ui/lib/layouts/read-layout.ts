import { ReadFrame } from "@/components/read/ReadFrame";
import { ReadIssues } from "@/app/p/[project]/issues/components/ReadIssues";
import { ReadOverview } from "@/components/overview/ReadOverview";
import { ReadProjectHeader } from "@/components/project/ReadProjectHeader";
import { ReadProjects } from "@/components/projects/ReadProjects";
import { ReadSolution } from "@/app/s/[solution]/components/ReadSolution";
import type { Layout } from "@/types/layout";

/** Read: one column of cards under a bar. */
export class ReadLayout {
  static readonly PARTS: Layout = {
    Frame: ReadFrame,
    Home: ReadProjects,
    Projects: ReadProjects,
    Solution: ReadSolution,
    ProjectHeader: ReadProjectHeader,
    Overview: ReadOverview,
    Issues: ReadIssues,
  };
}
