import type { ProjectStore } from "./projects/project-store";

declare global {
  /** The store of the server (lib/workspace.ts): one for all the copies of the module that Next.js loads. */
  var qualisStore: ProjectStore | undefined;
}
