import { fileMark } from "@/lib/vocab";

export function FileMark({ path }: { path: string }) {
  return (
    <span className="ft" aria-hidden>
      {fileMark(path)}
    </span>
  );
}
