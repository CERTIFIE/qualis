import { useRouter } from "next/navigation";
import { Theme } from "@/lib/theme";
import type { ThemeChoice } from "@/types/theme-choice";

const YEAR = 60 * 60 * 24 * 365;

/** Keeps a new theme in this browser, and shows the page with it. */
export function useThemeChoice({ look, mode, moves }: ThemeChoice): (change: Partial<ThemeChoice>) => void {
  const router = useRouter();

  return (change) => {
    const theme = new Theme(look, mode, moves).with(change);

    document.cookie = `${Theme.COOKIE}=${theme.toString()}; path=/; max-age=${YEAR}; samesite=lax`;
    router.refresh();
  };
}
