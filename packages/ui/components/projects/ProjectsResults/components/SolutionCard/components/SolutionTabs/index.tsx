"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { Looks } from "@/components/shared/lib/looks";
import { SheetNames } from "./lib/sheet-names";
import type { SolutionTab } from "../../types/solution-tab";
import { FolderSheet } from "../FolderSheet";
import { MoreSheet } from "../MoreSheet";
import { ProjectPicker } from "../ProjectPicker";
import { FolderPlan } from "./lib/folder-plan";
import { TabKeys } from "./lib/tab-keys";
import { useDismiss } from "./lib/use-dismiss";
import { useNarrow } from "./lib/use-narrow";

/** The label of the folder: the tab of the whole solution. */
const LABEL = `${Looks.LABEL} relative -mb-px h-7 self-start rounded-t-[9px] border border-b-0 border-line-strong bg-folder px-[18px] text-[10.5px] text-muted hover:text-fg focus-visible:-outline-offset-4 aria-selected:font-semibold aria-selected:text-accent aria-selected:shadow-[inset_0_2px_var(--accent)] phone:h-10`;
/** The folder itself, behind the sheets and the card. */
const FOLDER =
  "absolute inset-0 top-[27px] rounded-card rounded-tl-none border border-line-strong bg-folder phone:top-[39px]";
/** A row shows only the top of its sheets: the rest is behind the next row, or behind the card. */
const BEHIND = "relative flex h-[38px] gap-2.5 px-[22px] pt-2.5 phone:h-[46px]";
const FRONT = "relative flex h-[30px] gap-2.5 pr-9 pl-10 phone:h-[38px]";

/** The card of a solution as a folder: its label is the whole solution, and its sheets are the projects. */
export function SolutionTabs({ label, tabs }: { label: string; tabs: SolutionTab[] }) {
  const [current, setCurrent] = useState(0);
  const [isOpen, setOpen] = useState(false);
  const isNarrow = useNarrow();
  const folder = useRef<HTMLDivElement>(null);
  const id = useId();
  const panelId = `${id}-panel`;
  // A project may leave the solution while its tab is open.
  const shown = Math.min(current, tabs.length - 1);
  const names = SheetNames.of(tabs.map((tab) => tab.name));
  const projects = tabs.map((tab, index) => ({ tab, name: names[index] ?? tab.name, index })).slice(1);
  const withSheet = FolderPlan.sheets(projects.length, isNarrow);
  const hidden = projects.slice(withSheet);
  const sheetOf = (index: number) => (index > withSheet ? `${id}-more` : `${id}-${index}`);

  const focus = (sheet: string) => document.getElementById(sheet)?.focus({ preventScroll: true });

  useDismiss(folder, isOpen, (withEscape) => {
    setOpen(false);

    if (withEscape) {
      focus(`${id}-more`);
    }
  });

  const choose = (index: number) => {
    setCurrent(index);
    setOpen(false);
    focus(sheetOf(index));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const next = TabKeys.next(e.key, shown, tabs.length);

    if (next !== null) {
      e.preventDefault();
      choose(next);
    }
  };
  const sheets = projects
    .slice(0, withSheet)
    .map(({ tab, name, index }) => (
      <FolderSheet
        key={tab.id}
        id={sheetOf(index)}
        panelId={panelId}
        tab={tab}
        name={name}
        isShown={index === shown}
        onChoose={() => choose(index)}
      />
    ));
  const { behind, front } = FolderPlan.rows(sheets);

  return (
    <div ref={folder} data-slot="solution" className="relative flex min-w-0 flex-col">
      <i className={FOLDER} aria-hidden />
      <div role="tablist" aria-label={label} tabIndex={-1} className="flex flex-col" onKeyDown={onKeyDown}>
        <button
          type="button"
          role="tab"
          id={sheetOf(0)}
          aria-selected={shown === 0}
          aria-controls={panelId}
          tabIndex={shown === 0 ? 0 : -1}
          className={LABEL}
          onClick={() => choose(0)}
        >
          {tabs[0]?.name}
        </button>
        {behind.length > 0 && <div className={BEHIND}>{behind}</div>}
        {front.length > 0 && (
          <div className={FRONT}>
            {front}
            {hidden.length > 0 && (
              <MoreSheet
                id={`${id}-more`}
                panelId={panelId}
                hidden={hidden.map(({ tab }) => tab)}
                shown={hidden.find(({ index }) => index === shown) ?? null}
                isOpen={isOpen}
                onToggle={() => setOpen(!isOpen)}
              />
            )}
          </div>
        )}
      </div>
      <div className="relative flex flex-1 flex-col">
        <div
          key={tabs[shown]?.id}
          role="tabpanel"
          id={panelId}
          aria-labelledby={sheetOf(shown)}
          className="flex flex-1 flex-col"
        >
          {tabs[shown]?.panel}
        </div>
        {isOpen && (
          <ProjectPicker label={label} rows={projects} current={shown} startsInSearch={!isNarrow} onChoose={choose} />
        )}
      </div>
    </div>
  );
}
