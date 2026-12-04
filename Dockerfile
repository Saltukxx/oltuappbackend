# Build stage
FROM node:20-slim AS builder

RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
COPY prisma ./prisma/

RUN npm ci

RUN npx prisma generate

COPY tsconfig.json ./
COPY src ./src

RUN npm run build

# Production stage
FROM node:20-slim AS production

RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
COPY prisma ./prisma/

# prisma (CLI) is a runtime dependency: pinned by package-lock, used by migrate deploy.
RUN npm ci --omit=dev && ./node_modules/.bin/prisma generate && npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY scripts/docker-entrypoint.sh scripts/migrate.sh ./scripts/

RUN chmod +x scripts/docker-entrypoint.sh scripts/migrate.sh && mkdir -p uploads config

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3001/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["./scripts/docker-entrypoint.sh"]
