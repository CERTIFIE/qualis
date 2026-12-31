import type { Piece } from "@/lib/line-marks";

/** A piece of a line: its colour inside, the mark of an issue around. */
export function SourcePiece({ piece: { text, kind, mark } }: { piece: Piece }) {
  return <span data-mark={mark}>{kind ? <span data-token={kind}>{text}</span> : text}</span>;
}
