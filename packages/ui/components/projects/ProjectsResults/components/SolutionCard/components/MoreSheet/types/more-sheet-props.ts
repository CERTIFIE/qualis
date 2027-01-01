import type { SolutionTab } from "../../../types/solution-tab";

export interface MoreSheetProps {
  id: string;
  panelId: string;
  /** The projects without a sheet of their own. */
  hidden: SolutionTab[];
  /** The one of them that the card shows, with the name to write. */
  shown: { tab: SolutionTab; name: string } | null;
  isOpen: boolean;
  onToggle: () => void;
}
