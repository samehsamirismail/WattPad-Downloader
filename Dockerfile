# Four images from one file: docker build --target web|worker|ops|all .
FROM node:24-bookworm-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1 CI=1
RUN npm install --global pnpm@12.31.0
WORKDIR /app

FROM base AS build
COPY . .
RUN pnpm install --frozen-lockfile --filter web... && pnpm build && node scripts/check-bundle.ts && rm -rf apps/web/.next/cache

FROM base AS web
ENV NODE_ENV=production
COPY . .
RUN pnpm install --frozen-lockfile --prod --filter web... --store-dir /tmp/store && rm -rf /tmp/store
COPY --from=build /app/apps/web/.next apps/web/.next
WORKDIR /app/apps/web
USER node
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0"]

# The Playwright image brings Chromium with the libraries it needs. Its version must match playwright-core.
FROM mcr.microsoft.com/playwright:v1.66.1-noble AS worker
ENV NODE_ENV=production CI=1
RUN npm install --global pnpm@12.31.0
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile --prod --filter worker... --store-dir /tmp/store && rm -rf /tmp/store
WORKDIR /app/apps/worker
USER pwuser
CMD ["node", "--conditions=react-server", "src/main.ts"]

FROM postgres:17-trixie AS ops
RUN apt-get update && apt-get install --yes --no-install-recommends age awscli ca-certificates curl jq && rm -rf /var/lib/apt/lists/*
ENV SUPABASE_TELEMETRY_DISABLED=1
COPY apps/ops/common.sh /ops/
COPY apps/ops/migrate apps/ops/backup apps/ops/restore /usr/local/bin/
COPY supabase /ops/supabase
# The same version as in package.json, checked against the checksum in its release.
RUN curl --fail --silent --show-error --location https://github.com/supabase/cli/releases/download/v3.8.0/supabase_3.8.0_linux_amd64.deb --output /tmp/s.deb \
  && echo '6369e8858e1f05838fa44ea7304a4d20b6b8ffaa26f2d6a2e66945950456312d  /tmp/s.deb' | sha256sum --check --quiet \
  && dpkg --install /tmp/s.deb && rm /tmp/s.deb
USER postgres
ENTRYPOINT []
CMD ["backup"]

# Website and worker in one container, for hosts that offer a single small service.
FROM worker AS all
USER root
COPY --from=web /app /site
COPY apps/ops/start-all /usr/local/bin/
USER pwuser
EXPOSE 3000
CMD ["start-all"]
