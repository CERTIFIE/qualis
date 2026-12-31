/** Props of the page of a solution, as Next.js gives them. */
export interface SolutionPageProps {
  params: Promise<{ solution: string }>;
}
