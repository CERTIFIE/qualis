import type { CodeBlockProps } from "./types/code-block-props";
import { CopyButton } from "../CopyButton";

/** A piece of code to read and to copy. */
export function CodeBlock({ heading, text, children }: CodeBlockProps) {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-soft">
      <div className="flex items-center justify-between border-b border-line pr-1 pl-3 font-mono text-[11px] text-faint [&>span]:py-1.5">
        {heading}
        <CopyButton
          text={text}
          className="inline-flex items-center gap-1 rounded-md px-[9px] py-[5px] text-[10.5px] tracking-[0.06em] uppercase hover:text-fg [&_svg]:size-3"
        />
      </div>
      <pre className="overflow-x-auto px-3.5 py-3 text-[12.5px] leading-[1.65] text-fg">{children}</pre>
    </div>
  );
}
