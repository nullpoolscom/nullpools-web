import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

const appDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(appDir, "src"),
    },
    dedupe: ["react", "react-dom"],
  },
  server: {
    host: "0.0.0.0",
  },
  preview: {
    host: "0.0.0.0",
    port: Number(process.env.PORT) || 4173,
    strictPort: true,
    // Hosts allowed to reach `vite preview`. Railway-generated domains are
    // allowed by default; add custom domains with PREVIEW_ALLOWED_HOSTS
    // (comma-separated, a leading dot allows subdomains).
    allowedHosts: [
      ".up.railway.app",
      ".railway.app",
      ...(process.env.PREVIEW_ALLOWED_HOSTS ?? "")
        .split(",")
        .map((host) => host.trim())
        .filter(Boolean),
    ],
    // The app calls same-origin `/api/*`. Forward it to the Nullpools API
    // service when API_PROXY_TARGET is set (for example a Railway private URL).
    proxy: process.env.API_PROXY_TARGET
      ? {
          "/api": {
            target: process.env.API_PROXY_TARGET,
            changeOrigin: true,
          },
        }
      : undefined,
  },
});
