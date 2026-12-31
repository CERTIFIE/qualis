import { ClassNames } from "@/lib/class-names";
import { useI18n } from "#i18n";

/** The quality gate of a card as a stamp on paper. */
export function GateStamp({ status }: { status: "passed" | "failed" }) {
  const { t } = useI18n();

  return (
    <span
      className={ClassNames.join(
        "flex-none rounded-sm border-2 border-current px-2 py-[5px] font-mono text-[12px] leading-none font-semibold tracking-[0.12em] uppercase",
        status === "failed" ? "transform-[rotate(-7deg)] text-danger" : "transform-[rotate(-4deg)] text-good",
      )}
    >
      {t(`status.${status}`)}
    </span>
  );
}
