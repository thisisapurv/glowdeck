import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss(), {
    name: "development-react-refresh",
    apply: "serve",
    transformIndexHtml(html) {
      // Vite's React refresh preamble needs inline script during development.
      return html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, "");
    },
  }],
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
