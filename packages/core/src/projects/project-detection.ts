import type { ProjectCandidate } from "./project-candidate.js";

/** The projects a folder contains. */
export interface ProjectDetection {
  /** Every candidate, sorted by path. */
  candidates: ProjectCandidate[];
  /** Workspace patterns of the root (`pnpm-workspace.yaml`, `workspaces` in package.json); null without any. */
  workspaces: string[] | null;
  /** Default solution name: the root's .sln/.slnx, otherwise the root package.json name, otherwise the folder name. */
  defaultName: string;
}
