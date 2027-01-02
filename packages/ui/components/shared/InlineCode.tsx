import { InOrder } from "@docs/components/InOrder.tsx";

/** Plain text with `inline code` in backticks (report format convention). */
export function InlineCode({ text }: { text: string }) {
  // The odd parts are the ones between backticks.
  return <InOrder of={text.split(/`([^`]+)`/)}>{(part, i) => (i % 2 ? <code>{part}</code> : part)}</InOrder>;
}
