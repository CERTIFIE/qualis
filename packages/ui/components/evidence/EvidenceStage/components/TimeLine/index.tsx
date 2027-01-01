import { useEffect, useRef } from "react";
import type { TimeLineProps } from "./types/time-line-props";
import { useI18n } from "#i18n";

/** The dates of every evidence, the latest at the bottom; on a phone, in a row with the latest at the end. */
export function TimeLine({ evidence, place, flyTo }: TimeLineProps) {
  const { t, format } = useI18n();
  const ordered = evidence.map((one, i) => ({ one, i })).reverse();
  const line = useRef<HTMLOListElement>(null);

  // The date of the evidence in front stays in view.
  useEffect(() => {
    const list = line.current;
    const current = list?.querySelector<HTMLElement>("[aria-current]");

    if (list && current) {
      list.scrollTop = current.offsetTop - list.clientHeight / 2;
      list.scrollLeft = current.offsetLeft - list.clientWidth / 2;
    }
  }, [place]);

  return (
    <ol
      ref={line}
      aria-label={t("evidence.dates")}
      className="relative my-auto flex max-h-full flex-col items-end overflow-auto scroll-smooth py-5 pr-1 [scrollbar-width:none] motion-reduce:scroll-auto phone:z-10 phone:my-0 phone:flex-row phone:bg-page phone:px-3 phone:py-0"
    >
      {ordered.map(({ one: { project, id, name, finishedAt }, i }) => (
        <li key={`${project}/${id}`} className="flex-none">
          <button
            type="button"
            title={name}
            aria-current={i === place ? "true" : undefined}
            onClick={() => flyTo(i)}
            className="group flex h-8 items-center gap-2.5 text-[12.5px] whitespace-nowrap text-muted hover:text-fg aria-[current]:font-semibold aria-[current]:text-fg phone:h-[52px] phone:flex-col-reverse phone:justify-center phone:gap-1.5 phone:px-2.5"
          >
            {format.dayAndYear(finishedAt)}
            <span
              aria-hidden
              className="h-0.5 w-4 rounded-full bg-current transition-[width] ease-smooth group-hover:w-[26px] group-aria-[current]:h-[3px] group-aria-[current]:w-9 motion-reduce:transition-none phone:h-3 phone:w-0.5 phone:group-hover:w-0.5 phone:group-aria-[current]:h-5 phone:group-aria-[current]:w-[3px]"
            />
          </button>
        </li>
      ))}
    </ol>
  );
}
