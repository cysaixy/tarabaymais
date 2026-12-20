# TarabayMais web app (React + Vite PWA): built with Node, served by nginx.
# docker-compose.yml at the repository root builds it for the local demo.
FROM node:24.24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .

# BUILD_MODE "demo" (the Docker demo) signs in through the Firebase Auth
# emulator at VITE_FIREBASE_AUTH_EMULATOR_URL; "production" ignores it.
# VITE_ values are built into the browser code: put no secrets in them.
ARG BUILD_MODE=production
ARG VITE_API_BASE_URL
ARG VITE_FIREBASE_API_KEY
ARG VITE_FIREBASE_AUTH_DOMAIN
ARG VITE_FIREBASE_PROJECT_ID
ARG VITE_FIREBASE_STORAGE_BUCKET
ARG VITE_FIREBASE_MESSAGING_SENDER_ID
ARG VITE_FIREBASE_APP_ID
ARG VITE_FIREBASE_AUTH_EMULATOR_URL
RUN npm run build -- --mode "$BUILD_MODE"

FROM nginx:1.30-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
