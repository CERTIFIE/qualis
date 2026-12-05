import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
  // Self-contained server for the Docker image; file tracing starts at the monorepo root.
  output: "standalone",
  outputFileTracingRoot: fileURLToPath(new URL("../../", import.meta.url)),
  // Test fixtures are not part of the server.
  outputFileTracingExcludes: { "*": ["./test/**"] },
  poweredByHeader: false,
  // The dev server is often opened as 127.0.0.1; allow its HMR connection.
  allowedDevOrigins: ["127.0.0.1"],
  // The UI must not be framed by another site (clickjacking on its buttons), nor its responses sniffed as another type.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
