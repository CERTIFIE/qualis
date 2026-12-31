import { Folder } from "@/lib/icons";

/** The badge of a folder in the lists. */
export function DirMark() {
  return (
    <span
      className="inline-grid h-[22px] w-[26px] flex-none place-items-center rounded-sm border border-transparent bg-bg font-mono text-[9.5px] tracking-[0.02em] text-faint"
      aria-hidden
    >
      <Folder className="size-[15px]" strokeWidth={1.75} />
    </span>
  );
}
