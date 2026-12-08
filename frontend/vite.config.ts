/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
// https://vite.dev/config/
export default defineConfig({
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./src/__tests__/setup.ts"],
    include: ["src/__tests__/**/*.{test,spec}.{ts,tsx}"],
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      // Serve the manifest and service worker in dev mode so the browser
      // doesn't report a "manifest syntax error" (which is really a 404).
      devOptions: {
        enabled: true,
        type: "module",
      },
      // Maisy's mood images are precached so she still shows when offline.
      includeAssets: [
        "favicon.ico",
        "apple-touch-icon.png",
        "assets/maisy/*.png",
      ],
      manifest: {
        id: "/",
        name: "TarabayMais - AI Farming Assistant",
        short_name: "TarabayMais",
        description: "AI farming assistant for corn farmers",
        theme_color: "#2e7d32",
        background_color: "#ffffff",
        display: "standalone",
        start_url: "/",
        scope: "/",
        screenshots: [
          {
            src: "screenshots/desktop.png",
            sizes: "1917x1077",
            type: "image/png",
            form_factor: "wide",
            label: "Farm dashboard",
          },
          {
            src: "screenshots/mobile.png",
            sizes: "330x745",
            type: "image/png",
            label: "Plant health scanner",
          },
        ],
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          {
            src: "pwa-maskable-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        // Opens the chat when the farmer taps the "May sagot na si Maisy" notification.
        importScripts: ["sw-notification-click.js"],
        runtimeCaching: [
          {
            // Maisy's pictures are kept after they first load, so she still shows
            // offline. The production build also precaches them (includeAssets);
            // this covers dev, where only index.html is precached.
            urlPattern: ({ url }) =>
              url.pathname.startsWith("/assets/maisy/") ||
              url.pathname === "/assets/mascot-maisy.png",
            handler: "CacheFirst",
            options: {
              cacheName: "maisy-images",
              expiration: {
                maxEntries: 30,
                maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
              },
            },
          },
          {
            // Authentication responses must never be shared through the
            // service-worker cache. The app stores `/auth/me` per Firebase UID
            // in AuthProvider instead, which makes offline startup safe on a
            // shared device.
            // Admin pages must not approve or delete based on an old saved answer.
            urlPattern: ({ url }) =>
              url.pathname.startsWith("/api/v1/") &&
              !url.pathname.startsWith("/api/v1/auth/") &&
              !url.pathname.startsWith("/api/v1/admin/"),
            handler: "NetworkFirst",
            options: {
              cacheName: "api-cache",
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 60 * 60 * 24, // 24 hours
              },
              networkTimeoutSeconds: 5,
            },
          },
          {
            urlPattern: ({ url }) => url.pathname.startsWith("/ai/"),
            handler: "NetworkFirst",
            options: {
              cacheName: "ai-cache",
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 60 * 60 * 24, // 24 hours
              },
              networkTimeoutSeconds: 10,
            },
          },
        ],
      },
    }),
  ],
});
