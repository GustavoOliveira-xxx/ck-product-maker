import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      // No dev, "/" abre a página inicial estática de public/index.html (no build ela já vira dist/index.html).
      name: "pagina-inicial-no-dev",
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          if (req.url === "/" || req.url?.startsWith("/?")) req.url = "/index.html" + req.url.slice(1);
          next();
        });
      },
    },
  ],
  root: ".",
  base: "./",
  publicDir: "public",
  build: {
    outDir: "dist",
    sourcemap: false,
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      // O app fica em app.html. A página inicial (public/index.html e public/inicio) é estática e copiada sem passar pelo bundler.
      input: { app: fileURLToPath(new URL("./app.html", import.meta.url)) },
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/three") || id.includes("@react-three")) return "three";
          if (id.includes("node_modules/motion") || id.includes("framer-motion")) return "motion";
          if (id.includes("node_modules/react") || id.includes("react-router")) return "react";
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
  },
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    environment: "node",
    setupFiles: ["tests/setup.ts"],
    testTimeout: 20000,
  },
} as never);
