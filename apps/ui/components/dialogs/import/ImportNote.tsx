"use client";

import { fDate } from "@/lib/format";
import { plural } from "../read-types";
import { Banner } from "../Banner";
import { SolutionPicker } from "./SolutionPicker";
import type { ImportState } from "./useImportFolder";

/** What the dialog says about the folder shown: an error, what it contains, or the projects found below it. */
export function ImportNote({ state }: { state: ImportState }) {
  const { error, data, path, failure, shown, offerSolution, status } = state;

  if (error === "outside") {
    return <Banner warn>Outside the browse root. Only folders under <code>{data?.root}</code> can be imported.</Banner>;
  } else if (error === "not-found" || error === "not-a-folder") {
    return <Banner warn><b>Folder not found:</b> <code>{path}</code></Banner>;
  } else if (error === "root-missing") {
    return <Banner warn>The browse root <code>{data?.root}</code> does not exist. Set <code>QUALIS_BROWSE_ROOT</code> or mount a folder there.</Banner>;
  } else if (failure) {
    return <Banner warn>{failure}</Banner>;
  } else if (shown?.solution) {
    return (
      <Banner>
        Already imported as the solution <b>{shown.solution.name}</b> ({plural(shown.solution.projects.length, "project", "projects")}). Use <b>Look for new projects</b> in its menu to add projects that appeared here.
      </Banner>
    );
  } else if (offerSolution) {
    return (
      <>
        {status?.solutionAnalysis ? (
          <Banner ok>
            <b>Analysed as a solution</b> · <b>{status.solutionAnalysis.name}</b>, {plural(status.solutionAnalysis.members.length, "project", "projects")}.
            {status.imported && (
              <>
                {" "}
                The project <b>{status.imported.name}</b> imported earlier from this folder only shows its analyses as one project: remove it from its menu once the solution is imported.
              </>
            )}
          </Banner>
        ) : status?.qualis && status.latest && (
          <Banner ok>
            <b>.qualis found</b> · {plural(status.qualis.analyses, "analysis", "analyses")} of <b>{status.latest.name}</b>. The folder also contains other projects: import only this one, or all of them as a solution.
          </Banner>
        )}
        <SolutionPicker state={state} />
      </>
    );
  } else if (status?.imported) {
    return <Banner>Already imported as <b>{status.imported.name}</b>. Qualis re-reads its <code>.qualis</code> folder on every visit.</Banner>;
  } else if (status?.qualis && status.conflict) {
    return <Banner warn>A project with the key <code>{status.conflict.key}</code> already reads <code>{status.conflict.folder}</code>. Remove it first to import this folder.</Banner>;
  } else if (status?.qualis && status.linkTo) {
    return (
      <Banner ok>
        <b>.qualis found</b> · {plural(status.qualis.analyses, "analysis", "analyses")} of <b>{status.latest?.name ?? status.linkTo.name}</b> (<code>{status.linkTo.key}</code>). A project with this key already exists with{" "}
        {plural(status.linkTo.uploads, "uploaded analysis", "uploaded analyses")}: the folder is linked to it and the history becomes the union, deduplicated by analysis id.
      </Banner>
    );
  } else if (status?.qualis && status.latest) {
    return (
      <Banner ok>
        <b>.qualis found</b> · {plural(status.qualis.analyses, "analysis", "analyses")} of <b>{status.latest.name}</b> (<code>{status.latest.key}</code>), latest {fDate(status.latest.finishedAt)}.
      </Banner>
    );
  } else if (status?.qualis) {
    return (
      <Banner>
        <b>.qualis found, but without a valid report.</b> You can import the folder now; analyses appear as soon as <code>qualis analyze</code> writes <code>.qualis/report.json</code>.
      </Banner>
    );
  } else if (shown) {
    return (
      <Banner warn>
        <b>No .qualis folder here.</b> Choose a project folder{shown.entries.length ? " below" : ""}, or run <code>qualis analyze</code> in this folder first.
      </Banner>
    );
  }

  return null;
}
