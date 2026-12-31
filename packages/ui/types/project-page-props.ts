import type { SearchParams } from "@/lib/page-query";

/** Props of the pages of a project, as Next.js gives them. */
export interface ProjectPageProps {
  params: Promise<{ project: string }>;
  searchParams: Promise<SearchParams>;
}
