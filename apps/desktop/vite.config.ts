import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

export default defineConfig({
  base: "./",
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  preview: { port: 4173 },
  build: {
    target: "es2022",
    // Fonts must stay real files: the CSP allows font-src from self only, not data: URIs.
    assetsInlineLimit: 0,
    // Two pages: the app, and the transparent pointer overlay window the Tauri shell opens.
    rollupOptions: { input: { main: resolve(__dirname, "index.html"), pointer: resolve(__dirname, "pointer.html") } },
  },
  test: { environment: "jsdom", globals: false, setupFiles: ["src/test-setup.ts"], include: ["src/**/*.test.{ts,tsx}"] },
});
