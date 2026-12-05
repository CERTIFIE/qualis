import { useTranslations } from "next-intl";
import type { FileView } from "@/lib/file-view";

/** Legend of the coverage and duplication marks of the source. */
export function CoverageLegend({ view }: { view: FileView }) {
  const t = useTranslations("file.legend");
  const { file } = view;

  return (
    <div className="legend">
      <span>
        <i className="sw-cov" style={{ background: "var(--cov-ok)" }} />
        {t("covered")}
      </span>
      <span>
        <i className="sw-cov" style={{ background: "var(--cov-no)" }} />
        {t("notCovered")}
      </span>
      <span>
        <i className="sw-cov" style={{ background: "repeating-linear-gradient(180deg,var(--cov-part) 0 4px,transparent 4px 6px)" }} />
        {t("partial")}
      </span>
      <span>
        <i className="sw-cov" style={{ background: "var(--dup)" }} />
        {t("duplicated")}
      </span>
      {(file.newLines?.length ?? 0) > 0 && (
        <span>
          <i className="sw-cov" style={{ background: "var(--accent)" }} />
          {t("newCode")}
        </span>
      )}
    </div>
  );
}
