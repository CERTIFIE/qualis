
import { TriangleAlert } from "@/components/icons";
import { fDebt, fInt, fPct } from "@/lib/format";
import type { FileView } from "@/lib/file-view";

/** Measures of the file: size, issues, debt, coverage, complexity, maintainability and duplication. */
export function FileMeasures({ view }: { view: FileView }) {
  const { file, dupLines, cov } = view;

  return (
    <div className="measures-strip mt">
      <div>
        <div className="l">Lines of code</div>
        <div className="v tabular">
          {fInt(file.measures.ncloc)} <span className="text-xs font-normal text-faint">/ {fInt(file.measures.lines)}</span>
        </div>
      </div>
      <div>
        <div className="l">Issues</div>
        <div className="v tabular">{fInt(file.measures.issues)}</div>
      </div>
      <div>
        <div className="l">Technical debt</div>
        <div className="v tabular">{fDebt(file.measures.technicalDebtMinutes)}</div>
      </div>
      <div>
        <div className="l">Coverage</div>
        <div className="v tabular">
          {file.coverage ? fPct(cov) : <span className="text-faint">—</span>}
          {file.coverage?.notInReports && <TriangleAlert aria-label="Not in any coverage report" className="size-3.5 text-warning" strokeWidth={1.75} />}
        </div>
      </div>
      <div>
        <div className="l">Complexity</div>
        <div className="v tabular">
          {fInt(file.measures.complexity)} <span className="text-xs font-normal text-faint">cog. {fInt(file.measures.cognitiveComplexity)}</span>
        </div>
      </div>
      <div>
        <div className="l">Min. maintainability</div>
        <div className="v tabular">{file.measures.maintainabilityIndex ?? "—"}</div>
      </div>
      <div>
        <div className="l">Duplicated lines</div>
        <div className="v tabular">{fInt(dupLines)}</div>
      </div>
    </div>
  );
}
