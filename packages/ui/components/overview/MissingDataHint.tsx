import type { MissingData } from "@qualis/schema";
import type { ReactNode } from "react";

/** How to get the data; a command in it is shown as code. */
function fixOf({ fix = "", runner }: MissingData) {
  const command = runner?.command;
  const at = command ? fix.indexOf(command) : -1;

  if (!command || at < 0) {
    return fix;
  }

  return (
    <>
      {fix.slice(0, at)}
      <code className="break-all">{command}</code>
      {fix.slice(at + command.length)}
    </>
  );
}

/** Why a measure has no data and how to get it, from the report; `children` for reports written before it said so. */
export function MissingDataHint({ data, children }: { data: MissingData | undefined; children: ReactNode }) {
  if (!data) {
    return children;
  }

  return (
    <>
      {data.message}
      {data.fix && (
        <>
          <br />
          <br />
          {fixOf(data)}
        </>
      )}
    </>
  );
}
