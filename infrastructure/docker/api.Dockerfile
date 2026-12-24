# syntax=docker/dockerfile:1.7
# Learnova API and background worker (same image, different command).
# Build from the repository root:  docker build -f infrastructure/docker/api.Dockerfile .

FROM node:24-bookworm-slim AS base
WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/*

# Every workspace manifest, so `npm ci` can check the lockfile.
FROM base AS manifests
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/mobile/package.json apps/mobile/
COPY packages/api-client/package.json packages/api-client/
COPY packages/config/package.json packages/config/
COPY packages/constants/package.json packages/constants/
COPY packages/design-tokens/package.json packages/design-tokens/
COPY packages/shared-types/package.json packages/shared-types/
COPY packages/validation/package.json packages/validation/

# Full install for building and for running migrations (`prisma` is a dev tool).
FROM manifests AS build
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY apps/api/prisma apps/api/prisma
COPY apps/api/prisma.config.ts apps/api/
RUN npm ci -w @learnova/api --include=dev --no-audit --no-fund
COPY tsconfig.base.json ./
COPY packages packages
COPY apps/api apps/api
RUN npm run build -w @learnova/api
WORKDIR /app/apps/api
CMD ["npx", "prisma", "migrate", "deploy"]

# Production dependencies only. The Prisma client is generated into src/ and
# bundled into dist/, so the install scripts are not needed at runtime.
FROM manifests AS prod-deps
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
RUN npm ci -w @learnova/api --omit=dev --ignore-scripts --no-audit --no-fund \
  && npm rebuild argon2 \
  && mkdir -p apps/api/node_modules

FROM base AS runtime
ENV NODE_ENV=production \
    PORT=4000 \
    HOST=0.0.0.0
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=prod-deps /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY apps/api/package.json ./apps/api/package.json
COPY apps/api/public ./apps/api/public
WORKDIR /app/apps/api
RUN mkdir -p .data && chown -R node:node .data
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/server.js"]
