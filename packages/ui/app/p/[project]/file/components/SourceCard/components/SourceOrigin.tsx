import { Check, TriangleAlert } from "@/lib/icons";
import { Note } from "@/components/shared/Note";
import type { SourceResult } from "@/lib/projects/source-reader";
import { Rich } from "@/components/shared/Rich";

/** Where the source shown comes from, and whether it is still the one analysed. */
export function SourceOrigin({ source }: { source: SourceResult }) {
  switch (source.mode) {
    case "disk":
      return (
        <div className="px-3.5 pt-2.5">
          <Note icon={Check}>
            <Rich message="source.unchanged" params={{ path: source.path }} />
          </Note>
        </div>
      );
    case "disk-unverified":
      return (
        <div className="px-3.5 pt-2.5">
          <Note>
            <Rich message="source.unverified" params={{ path: source.path }} />
          </Note>
        </div>
      );
    case "changed":
      return (
        <output className="block px-3.5 pt-2.5">
          <Note warn icon={TriangleAlert}>
            <Rich message="source.changed" params={{ path: source.path }} />
          </Note>
        </output>
      );
    case "embedded":
      return (
        <div className="px-3.5 pt-2.5">
          <Note>
            <Rich message="source.embedded" />
          </Note>
        </div>
      );
    default:
      return null;
  }
}
