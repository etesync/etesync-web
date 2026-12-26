import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { VitePWA } from "vite-plugin-pwa";

function subresourceIntegrity(): Plugin {
  return {
    name: "subresource-integrity",
    apply: "build",
    enforce: "post",
    transformIndexHtml: {
      order: "post",
      handler(html, { bundle }) {
        if (!bundle) {
          return html;
        }
        return html.replace(
          /<(script|link)\b([^>]*?)\s(src|href)="([^"]+)"([^>]*)>/g,
          (tag, name, before, attr, url, after) => {
            const asset = bundle[url.replace(/^.*?assets\//, "assets/")];
            if (!asset || tag.includes("integrity=")) {
              return tag;
            }
            const content = asset.type === "chunk" ? asset.code : asset.source;
            const hash = createHash("sha384").update(content).digest("base64");
            return `<${name}${before} ${attr}="${url}" integrity="sha384-${hash}"${after}>`;
          }
        );
      },
    },
  };
}

export default defineConfig({
  base: process.env.PUBLIC_URL ?? "/",
  envPrefix: "REACT_APP_",
  build: {
    outDir: "build",
  },
  server: {
    port: 3000,
  },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      injectRegister: null,
      manifest: false,
      filename: "service-worker.js",
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,svg,json}"],
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        navigateFallback: "index.html",
        skipWaiting: true,
        clientsClaim: true,
      },
    }),
    subresourceIntegrity(),
  ],
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    environment: "jsdom",
    globals: true,
  },
});
