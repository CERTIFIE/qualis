import Link from "next/link";
import type { FileView } from "@/lib/file-view";
import { PanelSection } from "@/components/shared/PanelSection";
import { useI18n } from "#i18n";

/** Functions listed at most. */
const LIMIT = 8;

/** The most complex functions of the file; nothing when it has none. */
export function ComplexFunctions({ view }: { view: FileView }) {
  const { t } = useI18n();
  const functions = [...view.file.functions].sort((a, b) => b.complexity - a.complexity).slice(0, LIMIT);

  if (!functions.length) {
    return null;
  }

  return (
    <PanelSection title={t("file.complexFunctions")}>
      <ul>
        {functions.map((fn) => (
          <li key={`${fn.name}:${fn.range.startLine}:${fn.range.startColumn}`} className="group">
            <Link
              href={view.lineLink(fn.range.startLine)}
              className="grid grid-cols-[1fr_auto_auto] items-center gap-2.5 border-b border-line py-[7px] text-[12.5px] text-muted group-last:border-b-0"
              scroll={false}
            >
              <span className="truncate font-mono text-fg no-ligatures [a:hover>&]:underline">{fn.name}</span>
              <span className="tabular-nums text-faint" title={t("file.complexities")}>
                {t("file.functionComplexity", { cyclomatic: fn.complexity, cognitive: fn.cognitiveComplexity })}
              </span>
              <span className="tabular-nums" title={t("term.maintainabilityIndex")}>
                {t("file.functionIndex", { value: fn.maintainabilityIndex ?? "—" })}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </PanelSection>
  );
}
