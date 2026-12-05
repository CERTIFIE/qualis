# Runs the repository's tests in a clean Node.js 22 (with git, which the git tests use): build everything, then
# vitest. Without a .NET SDK the Roslyn helper is not built and its tests skip themselves.
FROM node:22
ENV CI=true NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile && pnpm run build
CMD ["pnpm", "exec", "vitest", "run"]
