import { InlineCode } from "@/components/common/InlineCode";

/** Plain text with `inline code` in backticks, paragraphs separated by blank lines (report format convention). */
export function RichText({ text }: { text: string | undefined }) {
  if (!text) {
    return null;
  }

  return (
    <>
      {text.split(/\n\s*\n/).map((para, i) => (
        <p key={i}>
          <InlineCode text={para} />
        </p>
      ))}
    </>
  );
}
