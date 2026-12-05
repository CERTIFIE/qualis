"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";

/** Wraps the source table and toggles coverage, duplication and issue marks without a round trip. */
export function CodeFrame({ toolbar, legend, children, notes }: { toolbar: { issues: number; duplications: number }; legend: ReactNode; children: ReactNode; notes?: ReactNode }) {
  const t = useTranslations("code.frame");
  const [cov, setCov] = useState(true);
  const [dup, setDup] = useState(true);
  const [iss, setIss] = useState(true);

  return (
    <div className="card">
      <div className="code-tools">
        <div className="flex flex-wrap gap-1.5">
          <label className="chk">
            <input type="checkbox" checked={cov} onChange={(e) => setCov(e.target.checked)} />
            {t("coverage")}
          </label>
          <label className="chk">
            <input type="checkbox" checked={dup} onChange={(e) => setDup(e.target.checked)} />
            {t("duplications")}{toolbar.duplications ? "" : <span className="muted"> {t("none")}</span>}
          </label>
          <label className="chk">
            <input type="checkbox" checked={iss} onChange={(e) => setIss(e.target.checked)} />
            {t("issues")} <span className="muted tabular">{toolbar.issues}</span>
          </label>
        </div>
        {legend}
      </div>
      {notes}
      <div className={`code ${cov ? "show-cov" : "hide-cov"} ${dup ? "" : "hide-dup"} ${iss ? "" : "hide-iss"}`}>{children}</div>
    </div>
  );
}
