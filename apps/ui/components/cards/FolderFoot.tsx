import { Folder } from "@/components/icons";

export function FolderFoot({ folder }: { folder: string }) {
  return (
    <span className="min-w-0" title={folder}>
      <Folder aria-hidden />
      <span className="mono path">{folder}</span>
    </span>
  );
}
