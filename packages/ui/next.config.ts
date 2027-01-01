import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server for the Docker image; file tracing starts at the monorepo root.
  output: "standalone",
  // The UI has no images to resize: without the optimizer the server has no native code, and is the same on every CPU.
  images: { unoptimized: true },
  outputFileTracingRoot: fileURLToPath(new URL("../../", import.meta.url)),
  // Test fixtures are not part of the server, nor is the image optimizer's library (see images).
  outputFileTracingExcludes: {
    "*": ["./test/**", "../../node_modules/.pnpm/sharp@*/**", "../../node_modules/.pnpm/@img+*/**"],
  },
  poweredByHeader: false,
  // The dev server is often opened as 127.0.0.1; allow its HMR connection.
  allowedDevOrigins: ["127.0.0.1"],
  // The UI must not be framed by another site (clickjacking on its buttons), nor its responses sniffed as another type.
  // The Content-Security-Policy, with a nonce per request, is set by proxy.ts.
  headers() {
    return Promise.resolve([
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
      // The UI shows the pages of the compliance evidence in frames of its own.
      { source: "/api/evidence/:path*", headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }] },
    ]);
  },
};

export default nextConfig;
