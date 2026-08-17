import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  envDir: "../..",
  plugins: [react()],
  server: { allowedHosts: true, proxy: { "/projects": "http://127.0.0.1:3000", "/controller": "http://127.0.0.1:3000", "/signer": { target: "http://127.0.0.1:3999", rewrite: (path) => path.replace(/^\/signer/, "") } } },
  build: { chunkSizeWarningLimit: 700 },
  test: { environment: "jsdom" },
});
