import { InlineCode } from "./InlineCode";

/** Plain text with `inline code` in backticks, paragraphs separated by blank lines (report format convention). */
export function RichText({ text }: { text: string | undefined }) {
  return (
    <>
      {text?.split(/\n\s*\n/).map((paragraph, i) => (
        <p key={i}>
          <InlineCode text={paragraph} />
        </p>
      ))}
    </>
  );
}
