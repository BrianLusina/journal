# BUILD: the app, then the server and the api/ functions bundled with the packages they import
FROM oven/bun:1.3.14-alpine AS builder

WORKDIR /usr/src/app

COPY package.json bun.lock ./
COPY apps/blog/package.json apps/blog/
COPY packages/cms/package.json packages/cms/
COPY packages/analytics/package.json packages/analytics/
COPY packages/flags/package.json packages/flags/
COPY packages/guards/package.json packages/guards/
COPY packages/server/package.json packages/server/
COPY apps/sites/package.json apps/sites/
COPY packages/ui/package.json packages/ui/
COPY packages/media/package.json packages/media/
RUN bun install --frozen-lockfile

COPY . /usr/src/app
RUN bun run build
RUN bun apps/blog/server/build.ts

# RUNTIME: no node_modules. The app's VITE_ variables and the functions' secrets are read from the
# container's environment when it starts, so one image serves every environment.
FROM oven/bun:1.3.14-alpine

WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /usr/src/app/apps/blog/dist ./dist
COPY --from=builder /usr/src/app/apps/blog/dist-server ./

# The unprivileged user of the oven/bun image.
USER bun

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O /dev/null "http://127.0.0.1:${PORT:-8080}/healthz" || exit 1
CMD ["bun", "server/index.js"]
