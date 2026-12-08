import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Sandbox sunucusu yalnızca index.html, app.js ve app.css sunar; CSP data: kaynağa izin vermez.
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    modulePreload: false,
    assetsInlineLimit: 0,
    rollupOptions: {
      output: { entryFileNames: "app.js", assetFileNames: "app.[ext]" },
    },
  },
});
