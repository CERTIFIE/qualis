import Link from "next/link";
import type { FileView } from "@/lib/file-view";
import { PanelSection } from "@/components/shared/PanelSection";
import { useI18n } from "#i18n";

/** The blocks of the file that are repeated, and where; nothing when there is none. */
export function FileDuplications({ view }: { view: FileView }) {
  const { t } = useI18n();

  if (!view.duplications.length) {
    return null;
  }

  return (
    <PanelSection title={t("term.duplications")}>
      {view.duplications.map(({ group, path, startLine, endLine }) => (
        <div key={`${group.id}:${startLine}`} className="mb-2 text-xs">
          <div className="text-faint">
            {t("file.duplicated", {
              from: String(startLine),
              to: String(endLine),
              tokens: String(group.tokens),
            })}
          </div>
          {group.occurrences
            .filter((o) => o.path !== path || o.startLine !== startLine)
            .map((o) => (
              <Link
                key={`${o.path}:${o.startLine}`}
                className="font-mono no-ligatures block py-0.5 text-fg hover:underline"
                href={view.occurrenceLink(o)}
              >
                {o.path}:{o.startLine}–{o.endLine}
              </Link>
            ))}
        </div>
      ))}
    </PanelSection>
  );
}
