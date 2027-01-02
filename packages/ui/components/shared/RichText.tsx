import { InOrder } from "@docs/components/InOrder.tsx";
import { InlineCode } from "./InlineCode";

/** Plain text with `inline code` in backticks, paragraphs separated by blank lines (report format convention). */
export function RichText({ text }: { text: string | undefined }) {
  return (
    <InOrder of={text?.split(/\n\s*\n/) ?? []}>
      {(paragraph) => (
        <p>
          <InlineCode text={paragraph} />
        </p>
      )}
    </InOrder>
  );
}
