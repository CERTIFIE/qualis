"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Text input bound to a search parameter (debounced, replaces the URL). */
export function ParamInput({ name, placeholder, className, reset = [] }: { name: string; placeholder: string; className?: string; reset?: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [value, setValue] = useState(params.get(name) ?? "");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => setValue(params.get(name) ?? ""), [params, name]);

  return (
    <input
      className={className}
      type="search"
      value={value}
      placeholder={placeholder}
      aria-label={placeholder}
      onChange={(e) => {
        const v = e.target.value;

        setValue(v);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          const next = new URLSearchParams(params.toString());

          if (v) {
            next.set(name, v);
          } else {
            next.delete(name);
          }

          for (const r of reset) {
            next.delete(r);
          }

          const qs = next.toString();

          router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
        }, 200);
      }}
    />
  );
}
