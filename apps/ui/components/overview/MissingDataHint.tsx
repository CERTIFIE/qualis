import type { MissingData } from "@qualis/schema";
import type { ReactNode } from "react";

/** Why a measure has no data and how to get it, from the report; `children` for reports written before it said so. */
export function MissingDataHint({ data, children }: { data: MissingData | undefined; children: ReactNode }) {
  if (!data) {
    return <>{children}</>;
  }

  const command = data.runner?.command;
  const fix = data.fix ?? "";
  const at = command ? fix.indexOf(command) : -1;

  return (
    <>
      {data.message}
      {fix && (
        <>
          <br />
          <br />
          {at >= 0 && command ? (
            <>
              {fix.slice(0, at)}
              <code className="break-all">{command}</code>
              {fix.slice(at + command.length)}
            </>
          ) : (
            fix
          )}
        </>
      )}
    </>
  );
}
