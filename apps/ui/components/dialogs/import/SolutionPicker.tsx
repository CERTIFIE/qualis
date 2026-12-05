"use client";

import { useTranslations } from "next-intl";
import { Folder } from "@/components/icons";
import type { ImportState } from "./useImportFolder";

/** The projects found in the sub-folders, to pick for a solution, and the solution's name. */
export function SolutionPicker({ state }: { state: ImportState }) {
  const t = useTranslations("dialogs.import.picker");
  const { shown, subProjects, solutionName, setSolutionName, picked, setPicked } = state;

  return (
    <div className="disc">
      <div className="disc-hd">
        <b>{t("found", { count: subProjects.length })}</b>
        <span className="text-faint">{t("depth")}</span>
      </div>
      <label className="disc-name">
        <span>{t("name")}</span>
        <input className="fsearch" value={solutionName} onChange={(e) => setSolutionName(e.target.value)} spellCheck={false} autoComplete="off" />
      </label>
      <div className="flist" role="group" aria-label={t("label")}>
        {shown!.discovered.map((d) => (
          <label key={d.path} className="frow pick">
            <input
              type="checkbox"
              checked={picked.has(d.path)}
              onChange={(e) => {
                const next = new Set(picked);

                if (e.target.checked) {
                  next.add(d.path);
                } else {
                  next.delete(d.path);
                }

                setPicked(next);
              }}
            />
            <Folder aria-hidden />
            <span className="nm">{d.rel || t("thisFolder")}</span>
            {d.name && <span className="pick-name">{d.name}</span>}
            {d.solution ? (
              <span className="badge" title={t("oneSolution")}>
                {t("moves", { name: d.solution.name })}
              </span>
            ) : d.imported ? (
              <span className="badge b-new">{t("imported")}</span>
            ) : (
              <span className="badge b-ok">{t("analyses", { count: d.analyses })}</span>
            )}
          </label>
        ))}
      </div>
    </div>
  );
}
