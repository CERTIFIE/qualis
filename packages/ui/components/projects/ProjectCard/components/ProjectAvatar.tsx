import { Looks } from "@/components/shared/lib/looks";
import { Initials } from "@/components/projects/lib/initials";

export function ProjectAvatar({ name }: { name: string }) {
  return (
    <span className={`${Looks.AVATAR} border-line-strong bg-soft font-mono text-[12px] tracking-[0.04em] text-muted`}>
      {Initials.of(name)}
    </span>
  );
}
