import { Geometry } from "@/lib/geometry";
import { MeterLooks } from "../lib/meter-looks";
import type { CoverageMeterProps } from "./types/coverage-meter-props";
import { useI18n } from "#i18n";
import type { I18n } from "@/lib/i18n/i18n";

/** The text at the right end: the target, else the branch coverage. */
function rightEnd({ target, branch }: CoverageMeterProps, { t, format }: I18n): string {
  if (target !== null) {
    return t("coverage.gate", { target: format.plainPercent(target) });
  }

  return branch === null ? "" : t("coverage.branch", { coverage: format.percent(branch) });
}

/** Coverage as a progress bar, with a tick at the quality-gate target when the gate has a coverage condition. */
export function CoverageMeter(props: CoverageMeterProps) {
  const i18n = useI18n();
  const { t, format } = i18n;
  const { coverage, line, target } = props;
  const spoken =
    target === null
      ? t("coverage.spoken", { coverage: format.percent(coverage) })
      : t("coverage.spokenTarget", { coverage: format.percent(coverage), target: format.plainPercent(target) });

  return (
    <div className={MeterLooks.BOX}>
      <span className="sr-only">{spoken}</span>
      <div className={MeterLooks.TRACK} aria-hidden>
        <i className={MeterLooks.FILL} {...Geometry.of({ width: Geometry.percent(coverage) })} />
        {target !== null && (
          <span className={`${MeterLooks.MARK} bg-fg`} {...Geometry.of({ left: Geometry.percent(target) })} />
        )}
      </div>
      <div className={MeterLooks.ENDS}>
        <span>{t("coverage.line", { coverage: format.percent(line) })}</span>
        <span>{rightEnd(props, i18n)}</span>
      </div>
    </div>
  );
}
