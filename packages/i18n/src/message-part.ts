/** A piece of a message: text, or the text inside a tag. */
export interface MessagePart {
  /** The tag around it; null for plain text. */
  readonly tag: string | null;
  readonly text: string;
}
