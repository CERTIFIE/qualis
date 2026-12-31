import type { MarkToggleProps } from "./types/mark-toggle-props";

/** The checkbox that shows or hides one kind of marks in the source. */
export function MarkToggle({ isOn, onChange, children }: MarkToggleProps) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-line bg-bg px-2.5 py-[5px] font-mono text-[10.5px] tracking-[0.06em] text-muted uppercase has-[input:checked]:border-line-strong has-[input:checked]:text-fg">
      <input type="checkbox" className="accent-fg" checked={isOn} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  );
}
