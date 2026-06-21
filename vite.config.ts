import { defineConfig } from "vite";

// GitHub Pages serves this app at https://<user>.github.io/gais/
// so Vite needs base: "/gais/" baked into index.html, manifest, and SW paths.
const REPO_NAME = "gais";
const BASE = process.env.VITE_BASE ?? `/${REPO_NAME}/`;

export default defineConfig({
  base: BASE,
  build: {
    outDir: "dist",
    target: "es2020",
    sourcemap: false,
  },
  server: {
    host: "127.0.0.1",
    port: 5184,
    strictPort: false,
  },
  preview: {
    host: "127.0.0.1",
    port: 5185,
    strictPort: false,
  },
});
