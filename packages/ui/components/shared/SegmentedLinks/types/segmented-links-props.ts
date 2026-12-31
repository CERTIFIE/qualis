/** Props of SegmentedLinks. */
export interface SegmentedLinksProps {
  /** What is chosen, for screen readers. */
  label: string;
  /** The text of each choice, by key. */
  options: Readonly<Record<string, string>>;
  current: string;
  hrefOf: (key: string) => string;
}
