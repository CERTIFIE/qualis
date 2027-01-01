import type { SolutionTab } from "../../../types/solution-tab";

export interface FolderSheetProps {
  id: string;
  panelId: string;
  tab: SolutionTab;
  /** The name to show: that of the project, or a shorter one. */
  name: string;
  isShown: boolean;
  onChoose: () => void;
}
