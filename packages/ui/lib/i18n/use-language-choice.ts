import { useRouter } from "next/navigation";
import { LanguageCookie } from "./language-cookie";

/** Keeps a new language in this browser, and shows the page in it. */
export function useLanguageChoice(): (code: string) => void {
  const router = useRouter();

  return (code) => {
    LanguageCookie.write(code);
    router.refresh();
  };
}
