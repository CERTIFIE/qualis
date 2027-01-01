import { FavMark } from "@/components/favorites/FavMark";
import { FolderLooks } from "../../lib/folder-looks";
import { GateDot } from "../GateDot";
import type { FolderSheetProps } from "./types/folder-sheet-props";
import { useI18n } from "#i18n";

const SPOKEN = { failed: "solution.tabFailed", passed: "solution.tabPassed", none: "solution.tabNone" } as const;

/** The sheet of a project, behind the card: it keeps its place when it is chosen. */
export function FolderSheet({ id, panelId, tab, name, isShown, onChoose }: FolderSheetProps) {
  const { t } = useI18n();
  const gate = tab.gate ?? "none";

  return (
    <button
      type="button"
      role="tab"
      id={id}
      aria-selected={isShown}
      aria-controls={panelId}
      tabIndex={isShown ? 0 : -1}
      title={tab.name}
      className={FolderLooks.SHEET}
      onClick={onChoose}
    >
      <span className="flex min-w-0 items-center gap-[7px]">
        <GateDot gate={gate} />
        <span className="truncate">{name}</span>
        <span className="sr-only">{`, ${t(SPOKEN[gate])}`}</span>
        <FavMark projectKey={tab.id} />
      </span>
    </button>
  );
}
