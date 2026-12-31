import type { DependencySourceStatus } from "@qualis/schema";
import { Badge } from "@/components/shared/Badge";
import { SourceStatus } from "./components/SourceStatus";
import { useI18n } from "#i18n";

/** A source of advisories, with how much of its answer is new. */
export function SourceRow({ source }: { source: DependencySourceStatus }) {
  const { t } = useI18n();
  const { name, status, fromCache, staleSince, message } = source;

  return (
    <div>
      <dt>{name}</dt>
      <dd className="flex flex-wrap items-center gap-1.5">
        <SourceStatus source={source} />
        {fromCache > 0 && (
          <span className="text-xs text-faint">{t("dependencies.fromCache", { count: fromCache })}</span>
        )}
        {staleSince && <Badge tone="warn">{t("dependencies.staleSince", { date: staleSince.slice(0, 10) })}</Badge>}
        {message && status !== "ok" && <span className="text-xs text-muted">{message}</span>}
      </dd>
    </div>
  );
}
