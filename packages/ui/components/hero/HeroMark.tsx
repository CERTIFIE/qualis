import { ClassNames } from "@/lib/class-names";
import { QualisLogo } from "@docs/components/QualisLogo.tsx";

/** The mark of Qualis on its violet square. */
export function HeroMark({ className }: { className: string }) {
  return (
    <span
      className={ClassNames.join(
        "grid flex-none place-items-center bg-[linear-gradient(135deg,#a3a1ff,#6e6df2_55%,#4527a0)] text-white [&_svg]:size-[66%]",
        className,
      )}
    >
      <QualisLogo />
    </span>
  );
}
