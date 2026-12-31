import { Initials } from "@/components/projects/lib/initials";
import { Looks } from "@/components/shared/lib/looks";
import { Folders } from "@/lib/icons";

/** The folders of a solution; with the letters of the project shown in a corner, when one is. */
export function SolutionAvatar({ project }: { project?: string }) {
  return (
    <span className={`${Looks.AVATAR} relative border-accent/25 bg-accent-soft text-accent`} aria-hidden>
      <Folders className="size-[18px]!" />
      {project && (
        <b className="absolute -right-1.5 -bottom-1.5 min-w-5 rounded-[5px] border border-line-strong bg-bg px-[3px] text-center font-mono text-[9.5px] leading-[15px] font-medium text-fg">
          {Initials.of(project)}
        </b>
      )}
    </span>
  );
}
