import type { ReactNode } from "react";

/** A setting: its name, what the choice made means, and the switch. */
export function SettingRow({ name, note, children }: { name: string; note: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-3">
      <div className="min-w-0">
        <div className="text-[14px]">{name}</div>
        <div className="text-[12.5px] text-faint">{note}</div>
      </div>
      <div className="flex-none">{children}</div>
    </div>
  );
}
