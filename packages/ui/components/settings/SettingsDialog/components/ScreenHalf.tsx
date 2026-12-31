import type { LucideProps } from "lucide-react";
import { Monitor } from "@/lib/icons";

/** A screen, half light and half dark: the mode of the system. */
export function ScreenHalf(props: LucideProps) {
  return (
    <Monitor {...props}>
      <path d="M12 3h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8z" fill="currentColor" stroke="none" />
    </Monitor>
  );
}
