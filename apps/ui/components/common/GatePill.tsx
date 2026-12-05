import Link from "next/link";
import { CircleCheck, CircleMinus, CircleX } from "@/components/icons";
import { HeaderField } from "./HeaderField";

export function GatePill({ status, href }: { status: "passed" | "failed" | null; href?: string }) {
  const cls = status === "passed" ? "ok" : status === "failed" ? "fail" : "none";
  const Icon = status === "passed" ? CircleCheck : status === "failed" ? CircleX : CircleMinus;
  const body = (
    <>
      <Icon aria-hidden strokeWidth={1.75} />
      {status === "passed" ? "Passed" : status === "failed" ? "Failed" : "No analysis"}
    </>
  );

  return (
    <HeaderField label="Quality gate">
      {href ? (
        <Link href={href} className={`gate ${cls}`}>
          {body}
        </Link>
      ) : (
        <span className={`gate ${cls}`}>{body}</span>
      )}
    </HeaderField>
  );
}
