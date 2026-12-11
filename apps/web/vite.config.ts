import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/*
 * Sandbox sunucusu yalnızca index.html, app.js ve app.css sunar (apps/sandbox/src/main.ts);
 * CSP data: kaynağa izin vermez. Sayfalar React.lazy ile yazılmıştır
 * (components/shell/pages.ts) ama parçalar sunucuda henüz sunulmadığı için varsayılan derleme
 * tek app.js'tir: pages.ts yerine aynı arayüzü statik içe aktarımla veren pages-static.ts
 * kullanılır (tek dosyada lazy sarmalayıcı ~2 kB gzip ek yük getiriyor; ölçüm:
 * docs/devir/tasarim-dilim3-notlar.md). IZGI_SPLIT=1 parça çıktısını açar (assets/*.js);
 * sunucu bu yolu sunmaya başlayınca varsayılan yapılmalıdır.
 */
const split = process.env.IZGI_SPLIT === "1";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: split ? [] : [{ find: /^(.*\/shell)\/pages$/, replacement: "$1/pages-static" }],
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    modulePreload: false,
    assetsInlineLimit: 0,
    // Tüm CSS tek app.css'te kalır (sunucu yalnız onu sunar).
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        entryFileNames: "app.js",
        assetFileNames: "app.[ext]",
        chunkFileNames: "assets/[name]-[hash].js",
        // Tek dosya kipinde yanlışlıkla eklenen dinamik içe aktarım sunulamayan parça üretmesin.
        codeSplitting: split,
      },
    },
  },
});
