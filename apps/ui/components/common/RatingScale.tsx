import type { Rating } from "@qualis/schema";

/** Position on the A..E scale, a second encoding next to the letter. */
export function RatingScale({ rating }: { rating: Rating }) {
  const letters = ["A", "B", "C", "D", "E"] as const;

  return (
    <span aria-hidden>
      <span className="scale">
        {letters.map((l) => (
          <i key={l} className={l === rating ? "on" : undefined} style={l === rating ? { background: `var(--r-${l.toLowerCase()})` } : undefined} />
        ))}
      </span>
      <span className="scale-l">
        {letters.map((l) => (
          <span key={l}>{l}</span>
        ))}
      </span>
    </span>
  );
}
