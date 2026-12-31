import { Looks } from "@/components/shared/lib/looks";
import { ClassNames } from "@/lib/class-names";
import type { ProjectCardFrameProps } from "./types/project-card-frame-props";

const LIFT = `${Looks.LIFT} has-[>a:focus-visible]:border-line-strong has-[>a:focus-visible]:transform-[translateY(-3px)] has-[>a:focus-visible]:shadow-lift motion-reduce:has-[>a:focus-visible]:transform-none`;

/** The card of a project or of a solution. It lifts on hover, and when its main link has the focus. */
export function ProjectCardFrame({ children, isGhost, isStill, className }: ProjectCardFrameProps) {
  return (
    <div
      data-slot="project-card"
      className={ClassNames.join(
        "relative flex flex-col text-inherit",
        Looks.CARD_BOX,
        isGhost ? "border-dashed border-line-strong" : "border-line",
        !isStill && LIFT,
        className,
      )}
    >
      {children}
    </div>
  );
}
