"use client";

import { type ReactNode } from "react";
import { Check, Info, TriangleAlert } from "@/components/icons";

export function Banner({ children, warn, ok }: { children: ReactNode; warn?: boolean; ok?: boolean }) {
  const Icon = warn ? TriangleAlert : ok ? Check : Info;

  return (
    <div className={`note${warn ? " warn" : ""}`} role={warn ? "alert" : undefined}>
      <Icon aria-hidden />
      <span>{children}</span>
    </div>
  );
}
