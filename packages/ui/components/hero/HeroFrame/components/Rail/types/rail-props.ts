import type { RailProject } from "./rail-project";

/** Props of Rail. */
export interface RailProps {
  projects: RailProject[];
  solutions: Array<{ id: string; name: string }>;
}
