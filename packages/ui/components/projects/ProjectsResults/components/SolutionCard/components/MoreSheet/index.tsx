import { ChevronDown } from "@/lib/icons";
import { FolderLooks } from "../../lib/folder-looks";
import { GateDot } from "../GateDot";
import type { MoreSheetProps } from "./types/more-sheet-props";
import { useI18n } from "#i18n";

/** The last sheet: it opens the list of all the projects, and bears the name of the one chosen there. */
export function MoreSheet({ id, panelId, hidden, shown, isOpen, onToggle }: MoreSheetProps) {
  const { t } = useI18n();
  const failed = hidden.filter((tab) => tab.gate === "failed").length;
  const others = hidden.length - 1;

  return (
    <button
      type="button"
      role="tab"
      id={id}
      aria-selected={shown !== null}
      aria-controls={panelId}
      aria-haspopup="dialog"
      aria-expanded={isOpen}
      aria-label={
        shown
          ? t("solution.moreChosen", { name: shown.name })
          : t("solution.moreSpoken", { count: hidden.length, failed })
      }
      title={shown?.tab.name}
      className={FolderLooks.SHEET}
      onClick={onToggle}
    >
      <span className="flex w-full min-w-0 items-center gap-[7px]">
        {shown && <GateDot gate={shown.tab.gate ?? "none"} />}
        {!shown && failed > 0 && <GateDot gate="failed" />}
        <span className={shown ? "truncate" : "truncate font-medium text-accent"}>
          {shown ? shown.name : t("solution.more", { count: hidden.length })}
        </span>
        {shown && others > 0 && <span className="font-mono text-[11px] text-faint phone:hidden">+{others}</span>}
        <ChevronDown
          className={`ml-auto size-3 transition-transform motion-reduce:transition-none ${isOpen ? "rotate-180" : ""}`}
          aria-hidden
        />
      </span>
    </button>
  );
}
