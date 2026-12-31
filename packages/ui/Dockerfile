# syntax=docker/dockerfile:1
# Qualis web UI on port 3000, for linux/amd64 and linux/arm64: shows every project analysed below /workspace (its .qualis folders, read-only is enough)
# and writes nothing.
# Build from the repository root, so that the workspace packages are in the context:
#   pnpm docs:build          (the documentation shown under /docs, from docs/site/data)
#   docker build -f packages/ui/Dockerfile -t qualis-ui .
#   docker run --rm -p 127.0.0.1:3000:3000 -v ~/workspace:/workspace:ro qualis-ui

# Built once, on the platform of the builder: what it writes is JavaScript, the same for every platform.
FROM --platform=$BUILDPLATFORM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS build
ENV NEXT_TELEMETRY_DISABLED=1
# pnpm in the version pinned by packageManager in package.json.
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/schema/package.json packages/schema/
COPY packages/i18n/package.json packages/i18n/
COPY packages/ui/package.json packages/ui/
COPY docs/package.json docs/
# Only the UI, the workspace packages it depends on and the libraries of the documentation components it bundles. No
# scripts: the one of the repository installs the Git hooks of a checkout, and fails where there is none.
RUN pnpm install --frozen-lockfile --ignore-scripts --filter "@qualis/ui..." --filter @qualis/docs
COPY packages/schema packages/schema
COPY packages/i18n packages/i18n
COPY packages/ui packages/ui
# The documentation components and their data types, bundled with the UI.
COPY docs/types docs/types
COPY docs/lib docs/lib
COPY docs/components docs/components
COPY docs/dictionaries docs/dictionaries
# The UI type-checks against the compiled declarations of @qualis/schema and @qualis/i18n.
RUN pnpm --filter @qualis/ui exec tsc -p ../../packages/schema \
    && pnpm --filter @qualis/ui exec tsc -p ../../packages/i18n \
    && pnpm --filter @qualis/ui build
# Native code would be of the builder's platform only.
RUN test -z "$(find packages/ui/.next/standalone -name '*.node' -o -name '*.so' -o -name '*.so.*')"
# The user and the folder of the runtime image are made here: a RUN there would need emulation for another platform.
RUN addgroup -S qualis && adduser -S -G qualis -h /app qualis && mkdir /workspace

FROM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS runtime
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    QUALIS_BROWSE_ROOT=/workspace \
    QUALIS_DOCS_DIR=/app/docs
WORKDIR /app
COPY --from=build /etc/passwd /etc/group /etc/
COPY --from=build --chown=qualis:qualis /workspace /workspace
# Next.js standalone output: a minimal server with only the files it needs.
COPY --from=build --chown=qualis:qualis /repo/packages/ui/.next/standalone ./
COPY --from=build --chown=qualis:qualis /repo/packages/ui/.next/static ./packages/ui/.next/static
COPY --from=build --chown=qualis:qualis /repo/packages/ui/public ./packages/ui/public
COPY --chown=qualis:qualis docs/site/data ./docs
# Apache-2.0 section 4: the image carries the license and the attribution notices.
COPY --chown=qualis:qualis LICENSE NOTICE ./
LABEL org.opencontainers.image.title="Qualis UI" \
      org.opencontainers.image.source="https://github.com/CERTIFIE/qualis" \
      org.opencontainers.image.licenses="Apache-2.0"
USER qualis
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "packages/ui/server.js"]
