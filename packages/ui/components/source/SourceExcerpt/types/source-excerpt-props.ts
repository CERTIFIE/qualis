import type { FileView } from "@/lib/file-view";

/** Props of SourceExcerpt. */
export interface SourceExcerptProps {
  view: FileView;
  /** The whole source of the file. */
  text: string;
  from: number;
  to: number;
}
