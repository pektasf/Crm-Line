/**
 * Kysely veritabanı tip haritası.
 *
 * Şemanın tek kaynağı `packages/database/migrations/*.sql` dosyalarıdır
 * (AGENTS.md kural 3). Bu arayüz o şemanın TypeScript yansımasıdır ve elle
 * yazılmaz: migration'lar yerel, sahte veriyle çalışan bir veritabanına
 * uygulandıktan sonra üretilecektir (araç seçimi: doğrulanacak).
 *
 * İskelet aşamasında tablo tanımı yoktur.
 */
export type Database = Record<never, never>;
