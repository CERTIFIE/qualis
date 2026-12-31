import { vi } from "vitest";

// next/navigation without the router of Next.js: `vi.mock("next/navigation", async () => (await import(…)).navigation)`.

type Navigate = (url: string, options?: { scroll?: boolean }) => void;

export const router = {
  refresh: vi.fn<() => void>(),
  push: vi.fn<Navigate>(),
  replace: vi.fn<Navigate>(),
};

/** The URL the components see. */
export const location = { pathname: "/", search: "" };

export const navigation = {
  useRouter: () => router,
  usePathname: () => location.pathname,
  useSearchParams: () => new URLSearchParams(location.search),
  notFound: () => {
    throw new Error("NOT FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
};
