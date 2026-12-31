/** Plain text with `inline code` in backticks (report format convention). */
export function InlineCode({ text }: { text: string }) {
  // The odd parts are the ones between backticks.
  return <>{text.split(/`([^`]+)`/).map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part))}</>;
}
