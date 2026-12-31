import Link from "next/link";
import { Looks } from "@/components/shared/lib/looks";
import { SwitchTrack } from "@/components/shared/SwitchTrack";
import type { IssuesView } from "@/lib/issues-view";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";

/** Shows the issues on new code only; off and disabled when the analysis has none. */
export function NewCodeSwitch({ view }: { view: IssuesView }) {
  const { t } = useI18n();
  const { onlyNew } = view.filters;

  if (!view.hasNewCode) {
    return (
      <div className="border-b border-line py-3.5 first:pt-0 last:border-b-0">
        <span className={Looks.TOGGLE} role="switch" aria-checked={false} aria-disabled="true">
          <SwitchTrack />
          {t("issues.onlyNew")}
        </span>
        <div className="mt-1.5 text-xs text-faint">{t("issues.noReference")}</div>
      </div>
    );
  }

  return (
    <div className="border-b border-line py-3.5 first:pt-0 last:border-b-0">
      <Link
        href={view.self({ new: onlyNew ? null : "1" })}
        className={Looks.TOGGLE}
        role="switch"
        aria-checked={onlyNew}
        scroll={false}
      >
        <SwitchTrack />
        <span>
          <Rich
            message="issues.onlyNewCount"
            params={{ count: view.report.issues.filter((i) => i.isNew).length }}
            tags={{ n: (text) => <span className="tabular-nums text-faint">{text}</span> }}
          />
        </span>
      </Link>
    </div>
  );
}
