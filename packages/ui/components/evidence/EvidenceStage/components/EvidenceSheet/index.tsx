import { GateStatus } from "@/components/shared/lib/gate-status";
import { ClassNames } from "@/lib/class-names";
import { ProjectLinks } from "@/lib/project-links";
import { DepthLooks } from "../../lib/depth-looks";
import type { EvidenceSheetProps } from "./types/evidence-sheet-props";
import { useI18n } from "#i18n";

/** An evidence as a sheet: its date and its project on top, then the document itself. */
export function EvidenceSheet({ evidence, depth, onChoose }: EvidenceSheetProps) {
  const { t, format } = useI18n();
  const { icon: Icon } = GateStatus.PILL[evidence.gate];
  const date = format.dayAndYear(evidence.finishedAt);

  return (
    <article
      data-slot="evidence"
      data-depth={depth}
      inert={!DepthLooks.isSeen(depth)}
      className={ClassNames.join(
        "absolute inset-0 mx-auto flex max-w-[860px] origin-top flex-col overflow-hidden rounded-t-lg border border-b-0 border-line-strong bg-bg text-fg shadow-[0_-4px_24px_rgb(0_0_0/0.14)] transition-[translate,scale,opacity] duration-550 ease-smooth motion-reduce:transition-none",
        "after:pointer-events-none after:absolute after:inset-0 after:bg-page after:opacity-0 after:transition-opacity after:duration-550 after:ease-smooth motion-reduce:after:transition-none",
        DepthLooks.of(depth),
      )}
    >
      <button
        type="button"
        onClick={onChoose}
        aria-current={depth === 0 ? "true" : undefined}
        className="flex h-[38px] w-full flex-none items-center gap-2.5 border-b border-line bg-soft px-3.5 text-left text-[13px] whitespace-nowrap"
      >
        <b className="font-semibold">{date}</b>
        <span className="truncate text-muted">{evidence.name}</span>
        <span
          className={`ml-auto inline-flex items-center gap-1.5 [&_svg]:size-3.5 ${evidence.gate === "passed" ? "text-good" : "text-danger"}`}
        >
          <Icon aria-hidden />
          {t(`status.${evidence.gate}`)}
        </span>
      </button>
      {evidence.hasPage && depth <= DepthLooks.LAST_WITH_DOCUMENT && (
        <iframe
          src={ProjectLinks.toEvidence(evidence.project, evidence.id, "evidence.html")}
          title={t("evidence.document", { name: evidence.name, date })}
          sandbox="allow-popups allow-popups-to-escape-sandbox"
          inert={depth !== 0}
          className="w-full flex-1 bg-white"
        />
      )}
      {!evidence.hasPage && <p className="m-auto px-6 text-center text-muted">{t("evidence.onlyPdf")}</p>}
    </article>
  );
}
