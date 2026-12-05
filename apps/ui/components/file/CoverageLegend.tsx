

import type { FileView } from "@/lib/file-view";

/** Legend of the coverage and duplication marks of the source. */
export function CoverageLegend({ view }: { view: FileView }) {
  const { file } = view;

  return (
    <div className="legend">
      <span>
        <i className="sw-cov" style={{ background: "var(--cov-ok)" }} />
        Covered
      </span>
      <span>
        <i className="sw-cov" style={{ background: "var(--cov-no)" }} />
        Not covered
      </span>
      <span>
        <i className="sw-cov" style={{ background: "repeating-linear-gradient(180deg,var(--cov-part) 0 4px,transparent 4px 6px)" }} />
        Partial
      </span>
      <span>
        <i className="sw-cov" style={{ background: "var(--dup)" }} />
        Duplicated
      </span>
      {(file.newLines?.length ?? 0) > 0 && (
        <span>
          <i className="sw-cov" style={{ background: "var(--accent)" }} />
          New code
        </span>
      )}
    </div>
  );
}
