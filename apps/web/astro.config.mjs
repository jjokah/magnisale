import { appendFile, readdir } from "node:fs/promises";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://magnisale.com",
  // Each page is served from folder/index.html (see wrangler.jsonc).
  trailingSlash: "always",
  // Astro adds hashes for the scripts and styles emitted by the build.
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "base-uri 'none'",
        "object-src 'none'",
        "frame-src 'none'",
        "img-src 'self' data: https:",
        "connect-src 'self' https://api.web3forms.com",
        "form-action 'self' https://api.web3forms.com https://web3forms.com",
      ],
    },
  },
  build: { format: "directory", assets: "assets" },
  integrations: [
    react(),
    {
      name: "asset-cache-headers",
      hooks: {
        // A wildcard also matches Cloudflare's HTML 404 response for missing
        // chunks. Only give files present in this build a year-long lifetime.
        "astro:build:done": async ({ dir }) => {
          const assets = await readdir(new URL("assets/", dir), { withFileTypes: true });
          const rules = assets
            .filter((entry) => entry.isFile() && /\.(css|js|woff2)$/.test(entry.name))
            .map(({ name }) => `/assets/${name}\n  Cache-Control: public, max-age=31536000, immutable\n`);
          await appendFile(new URL("_headers", dir), "\n" + rules.join("\n"));
        },
      },
    },
  ],
  vite: {
    plugins: [tailwindcss()],
    // The year on the page until the browser can check it.
    define: { __BUILD_YEAR__: JSON.stringify(new Date().getFullYear()) },
  },
});
