import Link from "next/link";
import { Segmented } from "../Segmented";
import { Looks } from "../lib/looks";
import type { SegmentedLinksProps } from "./types/segmented-links-props";

/** A choice between views of a card, each with an address of its own. */
export function SegmentedLinks({ label, options, current, hrefOf }: SegmentedLinksProps) {
  return (
    <Segmented label={label}>
      {Object.entries(options).map(([key, text]) => (
        <Link
          className={Looks.SEGMENT}
          key={key}
          href={hrefOf(key)}
          aria-current={key === current ? "true" : undefined}
          scroll={false}
        >
          {text}
        </Link>
      ))}
    </Segmented>
  );
}
