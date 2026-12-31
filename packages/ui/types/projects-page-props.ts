import type { Snapshot } from "@/lib/projects/snapshot";

/** What the page of the projects shows: what is on disk, and the text searched. */
export interface ProjectsPageProps {
  snapshot: Snapshot;
  query: string;
}
