"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { ParamInputProps } from "./types/param-input-props";
import { useParamsLink } from "../lib/use-params-link";

/** Text input bound to a search parameter (debounced, replaces the URL). */
export function ParamInput({ name, placeholder, className, reset = [] }: ParamInputProps) {
  const router = useRouter();
  const { params, linkWith } = useParamsLink();
  const fromUrl = params.get(name) ?? "";
  const [value, setValue] = useState(fromUrl);
  const [synced, setSynced] = useState(fromUrl);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // The URL changed from outside (back, a link): the input follows it (adjusted while rendering, not in an effect).
  if (synced !== fromUrl) {
    setSynced(fromUrl);
    setValue(fromUrl);
  }

  const write = (text: string) => {
    setValue(text);
    clearTimeout(timer.current);

    timer.current = setTimeout(() => {
      const cleared = Object.fromEntries(reset.map((other) => [other, null]));

      router.replace(linkWith({ [name]: text, ...cleared }), { scroll: false });
    }, 200);
  };

  return (
    <input
      className={className}
      type="search"
      value={value}
      placeholder={placeholder}
      aria-label={placeholder}
      onChange={(e) => write(e.target.value)}
    />
  );
}
