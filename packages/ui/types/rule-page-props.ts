import type { SearchParams } from "@/lib/page-query";

/** Props of the page of a rule, as Next.js gives them. */
export interface RulePageProps {
  params: Promise<{ project: string; rule: string }>;
  searchParams: Promise<SearchParams>;
}
