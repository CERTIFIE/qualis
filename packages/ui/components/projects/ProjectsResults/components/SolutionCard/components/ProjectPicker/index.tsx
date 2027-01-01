"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { FavMark } from "@/components/favorites/FavMark";
import { Looks } from "@/components/shared/lib/looks";
import { Search } from "@/lib/icons";
import { GateDot } from "../GateDot";
import { PickerGroups } from "./lib/picker-groups";
import type { ProjectPickerProps } from "./types/project-picker-props";
import { useI18n } from "#i18n";

const BOX =
  "absolute -top-0.5 right-9 left-auto z-10 w-[340px] max-w-[calc(100%-36px)] animate-pop-in overflow-hidden rounded-card border border-line-strong bg-bg text-fg shadow-lift outline-none motion-reduce:animate-none phone:inset-x-0 phone:w-full phone:max-w-none";
const ROW =
  "flex min-h-[34px] w-full items-center gap-[9px] px-3.5 text-left text-[13px] hover:bg-soft focus-visible:bg-soft focus-visible:-outline-offset-2 aria-[current=true]:bg-accent-soft phone:min-h-11";
/** Where the arrows lead in the list. */
const STEPS: ReadonlyMap<string, 1 | -1> = new Map([
  ["ArrowDown", 1],
  ["ArrowUp", -1],
]);

/** All the projects of a solution, those that fail first, with a search. */
export function ProjectPicker({ label, rows, current, startsInSearch, onChoose }: ProjectPickerProps) {
  const { t, format } = useI18n();
  const [query, setQuery] = useState("");
  const box = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const groups = PickerGroups.of(rows, query);
  const [first] = groups.flatMap((group) => group.rows);

  useEffect(() => {
    (startsInSearch ? input : box).current?.focus({ preventScroll: true });
  }, [startsInSearch]);

  /** The arrows go through the search and the projects, around both ends. */
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const step = STEPS.get(e.key);

    if (step) {
      const stops = [...(box.current?.querySelectorAll<HTMLElement>("input, button") ?? [])];

      e.preventDefault();
      stops.at((stops.indexOf(e.currentTarget) + step) % stops.length)?.focus();
    }
  };

  return (
    <dialog ref={box} open aria-label={label} tabIndex={-1} className={BOX}>
      <form
        className="flex items-center gap-2 border-b border-line px-3.5"
        onSubmit={(e) => {
          e.preventDefault();

          if (first && query.trim()) {
            onChoose(first.index);
          }
        }}
      >
        <Search className="size-[15px] text-faint" aria-hidden />
        <input
          ref={input}
          type="text"
          aria-label={t("search.projects")}
          placeholder={t("search.projects")}
          autoComplete="off"
          className="h-[42px] min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-faint phone:text-[16px]"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
        />
      </form>
      <div className="max-h-[296px] overflow-y-auto pb-1.5">
        {groups.map((group) => (
          <section key={group.gate} aria-labelledby={`${id}-${group.gate}`}>
            <div
              className={`${Looks.LABEL} sticky top-0 flex justify-between bg-bg px-3.5 pt-[9px] pb-1 text-[10.5px] text-faint`}
            >
              <h3 id={`${id}-${group.gate}`}>{`${t(group.title)} · ${group.rows.length}`}</h3>
              <span>{t("term.coverage")}</span>
            </div>
            {group.rows.map(({ tab, name, index }) => (
              <button
                key={tab.id}
                type="button"
                aria-current={index === current || undefined}
                title={tab.name}
                className={ROW}
                onClick={() => onChoose(index)}
                onKeyDown={onKeyDown}
              >
                <GateDot gate={group.gate} />
                <span className="truncate">{name}</span>
                <FavMark projectKey={tab.id} />
                <span className="ml-auto font-mono text-[12px] text-faint">
                  {typeof tab.coverage === "number" ? format.percent(tab.coverage) : "—"}
                </span>
              </button>
            ))}
          </section>
        ))}
      </div>
      {!first && <p className="px-3.5 py-4 text-[13px] text-muted">{t("projects.noMatch", { query })}</p>}
    </dialog>
  );
}
