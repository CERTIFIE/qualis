import { Folder } from "@/lib/icons";

/** The folder of a project or of a solution, at the bottom of its card. */
export function FolderFoot({ folder }: { folder: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5" title={folder}>
      <Folder aria-hidden />
      <span className="inline-flex min-w-0 items-center gap-1.5 truncate font-mono no-ligatures">{folder}</span>
    </span>
  );
}
