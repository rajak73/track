# GrowthOS runtime image (production activation §35).
#
# One image serves both processes; the command decides which. Keeping them identical means
# the worker cannot drift from the code the web app is running.
#
#   web    → node apps/web/server.js
#   worker → pnpm --filter @growthos/worker start
FROM node:22-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable && apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# --- dependencies -------------------------------------------------------------------------
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc ./
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/
COPY packages/ai/package.json packages/ai/
COPY packages/integrations/package.json packages/integrations/
COPY packages/rendering/package.json packages/rendering/
COPY packages/analytics/package.json packages/analytics/
COPY packages/core/package.json packages/core/
COPY packages/jobs/package.json packages/jobs/
RUN pnpm install --frozen-lockfile

# --- build --------------------------------------------------------------------------------
FROM deps AS build
COPY . .
RUN pnpm --filter @growthos/db generate && pnpm --filter @growthos/web build

# --- runtime ------------------------------------------------------------------------------
FROM base AS runtime
ENV NODE_ENV=production
# Reel text is drawn with system fonts (rendering/compose.ts). Without them every word comes out
# as □□□. Noto covers Latin and every Indian script we localise to; only this stage renders.
RUN apt-get update && apt-get install -y --no-install-recommends fonts-noto-core \
  && rm -rf /var/lib/apt/lists/*
# APP_ENV is NOT defaulted here on purpose: every deployment must state what it is, so a
# staging container can never be mistaken for production by the boot-time config guard.
# Run as the image's unprivileged `node` user, not root: a compromised process then cannot
# modify the app or the system. It owns /app so local-disk storage (dev/staging only) still works.
COPY --from=build --chown=node:node /app /app
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/web/.next/standalone/apps/web/server.js"]
