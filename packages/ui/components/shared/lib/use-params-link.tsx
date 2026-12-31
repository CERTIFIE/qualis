import { usePathname, useSearchParams } from "next/navigation";

/** The parameters of the address, and the address of this page with some of them changed (empty or null: taken out). */
export function useParamsLink(): {
  params: URLSearchParams;
  linkWith: (changes: Record<string, string | null>) => string;
} {
  const pathname = usePathname();
  const params = useSearchParams();

  const linkWith = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());

    for (const [name, value] of Object.entries(changes)) {
      if (value) {
        next.set(name, value);
      } else {
        next.delete(name);
      }
    }

    const query = next.toString();

    return query ? `${pathname}?${query}` : pathname;
  };

  return { params, linkWith };
}
