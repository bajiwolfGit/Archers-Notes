FROM node:22-slim AS builder

# Required for Prisma / OpenSSL on Debian-based slim images
RUN apt-get update -y && apt-get install -y openssl ca-certificates && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy workspace manifests first for layer caching
COPY package.json package-lock.json* turbo.json ./
COPY apps/backend/package.json ./apps/backend/package.json
COPY apps/frontend/package.json ./apps/frontend/package.json

# Install all workspace dependencies (including devDependencies needed to build)
RUN npm ci

# Copy backend source & prisma schema
COPY apps/backend ./apps/backend

# Generate Prisma Client and compile TypeScript (ESM / nodenext)
WORKDIR /app/apps/backend
RUN npx prisma generate && npx nest build

# --- Runtime Stage ---
FROM node:22-slim AS runner

RUN apt-get update -y && apt-get install -y openssl ca-certificates && rm -rf /var/lib/apt/lists/*

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=5000

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/apps/backend/package.json ./apps/backend/package.json
COPY --from=builder /app/apps/backend/dist ./apps/backend/dist
COPY --from=builder /app/apps/backend/prisma ./apps/backend/prisma
COPY --from=builder /app/apps/backend/src/generated ./apps/backend/src/generated

WORKDIR /app/apps/backend

EXPOSE 5000

CMD ["node", "dist/src/main.js"]