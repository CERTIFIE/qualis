/** A colour of the gutters and what it means. */
export function LegendEntry({ color, children }: { color: string; children: string }) {
  return (
    <span className="inline-flex items-center gap-[5px]">
      <i className={`inline-block h-[13px] w-[3px] ${color}`} />
      {children}
    </span>
  );
}
