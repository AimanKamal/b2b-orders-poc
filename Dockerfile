FROM node:24-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

FROM base AS dependencies
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY prisma.config.ts ./
COPY prisma ./prisma
# Prisma config and route imports require a URL even during offline generation.
RUN DATABASE_URL=postgresql://localhost/unused ./node_modules/.bin/prisma generate

FROM dependencies AS init
COPY data ./data
USER node
CMD ["sh", "-ec", "./node_modules/.bin/prisma migrate deploy && node prisma/seed.mjs"]

FROM dependencies AS build
COPY . .
RUN DATABASE_URL=postgresql://localhost/unused npm run build

FROM base AS runtime
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
RUN mkdir -p .next/cache && chown node:node .next/cache
USER node
EXPOSE 3000
CMD ["node", "server.js"]
