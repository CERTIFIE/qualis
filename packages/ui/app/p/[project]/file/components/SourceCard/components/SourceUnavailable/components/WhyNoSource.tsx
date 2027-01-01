import type { SourceResult } from "@/lib/projects/source-reader";
import { Rich } from "@/components/shared/Rich";

/** Why the source of a file cannot be shown. */
export function WhyNoSource({ source, path }: { source: SourceResult; path: string }) {
  if (source.mode === "no-folder") {
    return <Rich message="source.noFolder" />;
  }

  if (source.mode === "not-analysed") {
    return <Rich message="source.notAnalysed" params={{ path }} />;
  }

  switch (source.mode === "missing" && source.reason) {
    case "too-large":
      return <Rich message="source.tooLarge" params={{ path }} />;
    case "binary":
      return <Rich message="source.binary" params={{ path }} />;
    default:
      return <Rich message="source.missing" params={{ path }} />;
  }
}
