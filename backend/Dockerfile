# TarabayMais API (Express + Prisma, Node 24). docker-compose.yml at the
# repository root builds it and sets its environment; see README.md.
FROM node:24.24-slim

# Prisma's migration engine needs OpenSSL.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# prisma and typescript are runtime dependencies, so the build needs no dev packages.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY . .
# "prisma generate" reads DATABASE_URL from prisma.config.ts but never connects,
# so a placeholder is enough here; the real URL comes from docker-compose.yml.
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" npm run build

EXPOSE 3000
# Waits for the database, applies migrations, loads the demo data when
# DEMO_SEED=true, then starts the API.
CMD ["node", "scripts/docker-start.cjs"]
