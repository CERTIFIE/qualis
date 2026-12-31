import Link from "next/link";
import { Geometry } from "@/lib/geometry";
import type { HotspotRowProps } from "./types/hotspot-row-props";

export function HotspotRow({ hotspot, rank, share, href }: HotspotRowProps) {
  return (
    <li className="group">
      <Link
        href={href}
        className="grid grid-cols-[22px_1fr_auto] items-center gap-3 border-b border-line px-4 py-2.5 group-last:border-b-0 hover:bg-soft"
      >
        <span className="font-mono text-[11px] text-faint">{rank}</span>
        <div className="min-w-0">
          <div className="truncate font-mono text-[12.5px]">{hotspot.name}</div>
          <div className="truncate text-left text-[12px] text-faint [direction:rtl]" title={hotspot.path}>
            <bdi>
              {hotspot.path}:{hotspot.startLine}
            </bdi>
          </div>
        </div>
        <div className="flex items-center gap-2.5 text-[15px] tabular-nums">
          <span className="h-1 w-16 overflow-hidden rounded-xs bg-line">
            <i className="block h-full bg-fg" {...Geometry.of({ width: `${share}%` })} />
          </span>
          {hotspot.value}
        </div>
      </Link>
    </li>
  );
}
