/** Props of TabsBar. */
export interface TabsBarProps {
  /** What the pages are about, for a screen reader. */
  label: string;
  tabs: ReadonlyArray<{ tab: string; text: string; href: string; count: number | null; isCurrent: boolean }>;
}
