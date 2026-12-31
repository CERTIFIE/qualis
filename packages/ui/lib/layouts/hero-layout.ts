import { HeroIssues } from "@/app/p/[project]/issues/components/HeroIssues";
import { HeroSolution } from "@/app/s/[solution]/components/HeroSolution";
import { HeroFrame } from "@/components/hero/HeroFrame";
import { HeroOverview } from "@/components/hero/HeroOverview";
import { HeroProjectHeader } from "@/components/hero/HeroProjectHeader";
import { HeroProjects } from "@/components/hero/HeroProjects";
import { HeroStart } from "@/components/hero/HeroStart";
import type { Layout } from "@/types/layout";

/** Hero: a rail on the side, a band of lines on top, a list with its details beside it, and a start page. */
export class HeroLayout {
  static readonly PARTS: Layout = {
    Frame: HeroFrame,
    Home: HeroStart,
    Projects: HeroProjects,
    Solution: HeroSolution,
    ProjectHeader: HeroProjectHeader,
    Overview: HeroOverview,
    Issues: HeroIssues,
  };
}
