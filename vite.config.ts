import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  base: "./",
  plugins: [react()],
  publicDir: "public",
  build: {
    rollupOptions: {
      input: {
        portal: `${projectRoot}index.html`,
        legal: `${projectRoot}legal.html`,
      },
    },
  },
});
