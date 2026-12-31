import { DataTable } from "@/components/shared/DataTable";
import { Search } from "@/lib/icons";
import { Empty } from "@/components/shared/Empty";
import { CodeColumns } from "@/lib/code-columns";
import type { CodeView } from "@/lib/code-view";
import { CodeRow } from "./components/CodeRow";
import { ColumnHeader } from "./components/ColumnHeader";
import { useI18n } from "#i18n";

export function CodeTable({ view }: { view: CodeView }) {
  const { t } = useI18n();

  if (!view.rows.length) {
    return (
      <Empty icon={Search} title={t("code.noFiles")}>
        {t("code.changeFilter")}
      </Empty>
    );
  }

  return (
    <DataTable>
      <thead>
        <tr>
          {CodeColumns.ALL.map((column) => (
            <ColumnHeader key={column.sort} view={view} column={column} />
          ))}
        </tr>
      </thead>
      <tbody>
        {view.rows.map((row) => (
          <CodeRow key={row.path} view={view} row={row} />
        ))}
      </tbody>
    </DataTable>
  );
}
