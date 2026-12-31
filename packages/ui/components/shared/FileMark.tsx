import { ClassNames } from "@/lib/class-names";
import { Vocabulary } from "@/lib/vocabulary";

/** The badge of a file in the lists: the letters of its language. */
export function FileMark({ path, isLarge }: { path: string; isLarge?: boolean }) {
  return (
    <span
      className={ClassNames.join(
        "inline-grid flex-none place-items-center rounded-sm border border-line-strong bg-bg font-mono tracking-[0.02em] text-muted",
        isLarge ? "h-[26px] w-8 text-[10.5px]" : "h-[22px] w-[26px] text-[9.5px]",
      )}
      aria-hidden
    >
      {Vocabulary.fileMark(path)}
    </span>
  );
}
