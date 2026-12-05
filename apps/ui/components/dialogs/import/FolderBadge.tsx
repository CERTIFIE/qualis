"use client";

import { Check, Folders } from "@/components/icons";
import { plural } from "../read-types";
import type { BrowseEntry } from "../read-types";

/** What a sub-folder holds: a solution, an imported project, projects further down or a .qualis folder. */
export function FolderBadge({ entry }: { entry: BrowseEntry }) {
  if (entry.solution) {
    return (
      <span className="badge b-new">
        <Folders aria-hidden />
        Solution
      </span>
    );
  }

  if (entry.imported) {
    return <span className="badge b-new">Imported</span>;
  }

  if (!entry.qualis && entry.inner > 0) {
    return <span className="badge">{plural(entry.inner, "project", "projects")} inside</span>;
  }

  if (!entry.qualis) {
    return null;
  }

  if (!entry.qualis.analyses) {
    return <span className="badge">.qualis · empty</span>;
  }

  return (
    <span className="badge b-ok">
      <Check aria-hidden />
      .qualis · {plural(entry.qualis.analyses, "analysis", "analyses")}
    </span>
  );
}
