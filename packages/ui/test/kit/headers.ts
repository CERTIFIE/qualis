// next/headers without a request: `vi.mock("next/headers", async () => (await import("./kit/headers.ts")).headers)`.

/** What the browser says of its language, and the one chosen in it. */
export const language: { accepted: string | null; cookie: string | undefined } = { accepted: null, cookie: undefined };

/** The cookie with the theme the pages are drawn with; undefined, as in a browser that never chose. */
export const theme: { cookie: string | undefined } = { cookie: "read.auto.moving" };

export const headers = {
  cookies: () =>
    Promise.resolve({
      get: (name: string) => {
        const value = new Map([
          ["qualis-language", language.cookie],
          ["qualis-theme", theme.cookie],
        ]).get(name);

        return value ? { name, value } : undefined;
      },
    }),
  headers: () => Promise.resolve({ get: (name: string) => (name === "accept-language" ? language.accepted : null) }),
};
