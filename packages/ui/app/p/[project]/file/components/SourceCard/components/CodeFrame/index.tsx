"use client";

import { useState } from "react";
import { Card } from "@/components/shared/Card";
import { ClassNames } from "@/lib/class-names";
import { MarkToggle } from "./components/MarkToggle";
import { CodeLooks } from "@/components/source/lib/code-looks";
import type { CodeFrameProps } from "./types/code-frame-props";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";

/** Wraps the source table and toggles coverage, duplication and issue marks without a round trip. */
export function CodeFrame({ toolbar, legend, children, notes }: CodeFrameProps) {
  const { t } = useI18n();
  const [coverage, setCoverage] = useState(true);
  const [duplications, setDuplications] = useState(true);
  const [issues, setIssues] = useState(true);

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-line bg-soft px-3 py-2">
        <div className="flex flex-wrap gap-1.5">
          <MarkToggle isOn={coverage} onChange={setCoverage}>
            {t("term.coverage")}
          </MarkToggle>
          <MarkToggle isOn={duplications} onChange={setDuplications}>
            {toolbar.duplications ? (
              t("term.duplications")
            ) : (
              <Rich
                message="file.noDuplications"
                tags={{ none: (text) => <span className="text-faint">{text}</span> }}
              />
            )}
          </MarkToggle>
          <MarkToggle isOn={issues} onChange={setIssues}>
            {t("term.issues")} <span className="text-faint tabular-nums">{toolbar.issues}</span>
          </MarkToggle>
        </div>
        {legend}
      </div>
      {notes}
      <div
        className={ClassNames.join(
          CodeLooks.BASE,
          coverage && CodeLooks.COVERAGE,
          duplications && CodeLooks.DUPLICATIONS,
          issues ? CodeLooks.MARKS : CodeLooks.NO_ISSUES,
        )}
        data-slot="code"
        data-hidden={ClassNames.join(!coverage && "coverage", !duplications && "duplications", !issues && "issues")}
      >
        {children}
      </div>
    </Card>
  );
}
