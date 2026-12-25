import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// Freebuff requires HMR to stay disabled and dev servers bound to 0.0.0.0.
export default defineConfig({
  plugins: [
    react(),
    // Installable PWA (Android/tablet via Chrome, desktop via any Chromium
    // browser). The manifest and the service worker are generated at build
    // time, so there is no server or paid service involved.
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: "auto",
      manifest: {
        name: "Fontes AI Admin Adjunta",
        short_name: "Admin Adjunta",
        description:
          "Fontes AI Admin Adjunta — the autonomous AI admin that hunts leads, tracks sales and runs your business 24/7.",
        lang: "pt",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait-primary",
        background_color: "#08080c",
        theme_color: "#08080c",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        // Decorative full-size art is not worth precaching: it would make the
        // install download megabytes heavier for no offline value.
        globIgnores: ["**/anime-*.png"],
        // Never let the service worker answer for the API: auth and business
        // data must always come from the network.
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith("/api/"),
            handler: "NetworkOnly",
          },
        ],
        cleanupOutdatedCaches: true,
      },
      devOptions: { enabled: false },
    }),
  ],
  // Clerk's CLI provisions dev keys as NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
  // (publishable keys are public by design); expose that prefix alongside
  // VITE_. CLERK_SECRET_KEY has neither prefix and never reaches the client.
  envPrefix: ["VITE_", "NEXT_PUBLIC_"],
  server: {
    host: "0.0.0.0",
    port: Number(process.env.PORT) || 5173,
    strictPort: false,
    hmr: false,
    // Vercel preview hostnames are generated per sandbox; allow the active preview host.
    allowedHosts: true,
  },
  build: {
    outDir: "dist",
    sourcemap: false,
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/recharts")) return "charts";
          if (id.includes("node_modules/framer-motion")) return "motion";
          return undefined;
        },
      },
    },
  },
});
