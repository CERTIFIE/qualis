import type { ReactNode } from "react";

/** The cards of the projects: one per row, two from 1280 px. */
export function ProjectsGrid({ children }: { children: ReactNode }) {
  return (
    <div data-slot="projects" className="grid grid-cols-1 gap-3.5 xl:grid-cols-2 phone:gap-2.5">
      {children}
    </div>
  );
}
