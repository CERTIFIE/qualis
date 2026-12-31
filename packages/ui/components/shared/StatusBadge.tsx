import { Badge } from "./Badge";
import { GateStatus, type Status } from "./lib/gate-status";
import { useI18n } from "#i18n";

export function StatusBadge({ status, label }: { status: Status; label?: string }) {
  const { t } = useI18n();
  const { tone, icon: Icon } = GateStatus.BADGE[status];

  return (
    <Badge tone={tone}>
      <Icon aria-hidden strokeWidth={1.75} />
      {label ?? t(`status.${status}`)}
    </Badge>
  );
}
