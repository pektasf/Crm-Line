import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["apps/*/src/**/*.test.ts", "packages/*/src/**/*.test.ts"],
    passWithNoTests: false,
    // T-07/T-09/T-31 gerçek PostgreSQL testleri aynı atılabilir DB'yi paylaşır ve claim
    // sorgusu kuruluşla sınırlı değildir; DB tanımlıyken dosyalar sırayla koşar.
    fileParallelism: !process.env.IZGI_TEST_DATABASE_URL,
  },
});
