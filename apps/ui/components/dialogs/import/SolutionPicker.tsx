"use client";

import { Folder } from "@/components/icons";
import { plural } from "../read-types";
import type { ImportState } from "./useImportFolder";

/** The projects found in the sub-folders, to pick for a solution, and the solution's name. */
export function SolutionPicker({ state }: { state: ImportState }) {
  const { shown, subProjects, solutionName, setSolutionName, picked, setPicked } = state;

  return (
    <div className="disc">
      <div className="disc-hd">
        <b>{plural(subProjects.length, "project", "projects")} in sub-folders</b>
        <span className="text-faint">up to 4 levels · node_modules, bin, obj, .git skipped</span>
      </div>
      <label className="disc-name">
        <span>Solution name</span>
        <input className="fsearch" value={solutionName} onChange={(e) => setSolutionName(e.target.value)} spellCheck={false} autoComplete="off" />
      </label>
      <div className="flist" role="group" aria-label="Projects to import">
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
            <span className="nm">{d.rel || "(this folder)"}</span>
            {d.name && <span className="pick-name">{d.name}</span>}
            {d.solution ? (
              <span className="badge" title="A project belongs to one solution">
                in {d.solution.name} · moves
              </span>
            ) : d.imported ? (
              <span className="badge b-new">Imported</span>
            ) : (
              <span className="badge b-ok">{plural(d.analyses, "analysis", "analyses")}</span>
            )}
          </label>
        ))}
      </div>
    </div>
  );
}
