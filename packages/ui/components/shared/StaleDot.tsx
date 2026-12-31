/** The pulsing dot of an analysis that is behind its branch. */
export function StaleDot() {
  return (
    <i
      className="size-1.5 flex-none animate-stale-pulse rounded-full bg-stale motion-reduce:animate-none"
      aria-hidden
    />
  );
}
