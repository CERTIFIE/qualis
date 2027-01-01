import { ArrowDown, ArrowUp, ExternalLink } from "@/lib/icons";
import { ProjectLinks } from "@/lib/project-links";
import type { StageBarProps } from "./types/stage-bar-props";
import { useI18n } from "#i18n";

const BUTTON =
  "inline-flex h-10 min-w-11 items-center justify-center gap-2 rounded-lg border border-line-strong px-3.5 text-[13.5px] hover:bg-soft disabled:cursor-default disabled:bg-transparent disabled:opacity-30 [&_svg]:size-4";

/** Under the sheets: back and forward in time, which evidence is in front, and its files. */
export function StageBar({ evidence, count, flight, flyTo }: StageBarProps) {
  const { t, format } = useI18n();
  const { project, id, name, finishedAt, revision, hasPage, hasPdf } = evidence;
  const file = (of: string) => ProjectLinks.toEvidence(project, id, of);
  const facts = [
    flight.place === 0 && t("evidence.latest"),
    t("evidence.place", { place: count - flight.place, total: count }),
    name,
    revision && t("evidence.commit", { revision: revision.slice(0, 8) }),
  ];

  return (
    <div className="relative z-10 col-span-full flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-card border border-line bg-bg px-[18px] py-3">
      <div className="flex gap-2.5 phone:order-2">
        <button
          type="button"
          className={BUTTON}
          aria-label={t("evidence.back")}
          disabled={flight.goal >= count - 1}
          onClick={() => flyTo(flight.goal + 1)}
        >
          <ArrowUp aria-hidden />
          <span className="phone:hidden">{t("evidence.backShort")}</span>
        </button>
        <button
          type="button"
          className={BUTTON}
          aria-label={t("evidence.forward")}
          disabled={flight.goal <= 0}
          onClick={() => flyTo(flight.goal - 1)}
        >
          <ArrowDown aria-hidden />
          <span className="phone:hidden">{t("evidence.forwardShort")}</span>
        </button>
      </div>
      <div className="flex-[1_1_220px] phone:flex-[1_1_50%]" aria-live="polite" data-slot="evidence-now">
        <b className="block text-[16px] leading-[1.3] font-semibold">{format.date(finishedAt)}</b>
        <span className="text-[12.5px] text-muted">{facts.filter(Boolean).join(" · ")}</span>
      </div>
      <div className="flex gap-2 phone:order-3">
        {hasPage && (
          <a className={BUTTON} href={file("evidence.html")} target="_blank" rel="noreferrer">
            {t("evidence.open")}
            <ExternalLink aria-hidden />
          </a>
        )}
        {hasPdf && (
          <a className={BUTTON} href={file("evidence.pdf")} download aria-label={t("evidence.pdf")}>
            {t("evidence.pdfShort")}
          </a>
        )}
        <a className={BUTTON} href={file("report.json")} download title={t("evidence.data")}>
          report.json
        </a>
      </div>
    </div>
  );
}
