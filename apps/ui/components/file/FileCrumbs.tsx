import Link from "next/link";
import type { FileView } from "@/lib/file-view";
import { projectHref } from "@/lib/project";

/** Path of the file, each folder a link to the code page. */
export function FileCrumbs({ view }: { view: FileView }) {
  const { slug, analysisParam, segs } = view;

  return (
    <div className="crumbs">
      {segs.map((s, k) =>
        k < segs.length - 1 ? (
          <span key={k} className="contents">
            <Link href={projectHref(slug, "code", { a: analysisParam, dir: segs.slice(0, k + 1).join("/") })}>{s}</Link>
            <span className="sep">/</span>
          </span>
        ) : (
          <b key={k} className="font-normal text-fg">
            {s}
          </b>
        ),
      )}
    </div>
  );
}
