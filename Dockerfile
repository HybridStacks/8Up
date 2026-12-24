# syntax=docker/dockerfile:1
# 8Up full-stack — Node 22 (built-in node:sqlite) + sharp (prebuilt glibc binaries)

FROM node:22-bookworm-slim AS build
WORKDIR /app

# sharp uses prebuilt optionalDependencies for linux-x64 / linux-arm64 (glibc).
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# ── Runtime ────────────────────────────────────────────────────────────────
FROM node:22-bookworm-slim AS runner
WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000

# Persistent volumes: Coolify should mount /app/data and /app/storage so the
# SQLite DB, generated documents, and logos survive redeploys.
RUN mkdir -p /app/data /app/storage/jobs /app/storage/logos /app/storage/tmp

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/next.config.ts ./next.config.ts
COPY --from=build /app/tsconfig.json ./tsconfig.json

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["npm", "run", "start"]
