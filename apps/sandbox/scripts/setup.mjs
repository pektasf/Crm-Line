// Sandbox'ı kurar: sır üretir (yazdırmaz), kapları başlatır, BOŞ sandbox DB'sine
// 0001-0004 uygular. Yalnızca bu compose projesinin yerel, atılabilir veritabanına dokunur.
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const envFile = `${root}.env.local`;
const migrations = fileURLToPath(
  new URL("../../../packages/database/migrations/", import.meta.url),
);

if (!existsSync(envFile)) {
  const wahaKey = randomBytes(32).toString("hex");
  const env = {
    SANDBOX_DB_PASSWORD: randomBytes(24).toString("hex"),
    SANDBOX_APP_DB_PASSWORD: randomBytes(24).toString("hex"),
    SANDBOX_WAHA_API_KEY: wahaKey,
    SANDBOX_WAHA_API_KEY_HASH: `sha512:${createHash("sha512").update(wahaKey).digest("hex")}`,
    SANDBOX_HMAC_KEY: randomBytes(32).toString("hex"),
    SANDBOX_CONTENT_KEY: randomBytes(32).toString("base64"),
  };
  const lines = Object.entries(env).map(([k, v]) => `${k}=${v}`);
  writeFileSync(envFile, `${lines.join("\n")}\n`, { mode: 0o600, flag: "wx" });
}
process.loadEnvFile(envFile);
if (!process.env.SANDBOX_PANEL_PASSWORD) {
  appendFileSync(
    envFile,
    `SANDBOX_PANEL_PASSWORD=${randomBytes(12).toString("hex")}
`,
  );
}

const compose = ["compose", "--env-file", envFile, "-f", `${root}docker-compose.yml`];
const docker = (args, input) =>
  execFileSync("docker", [...compose, ...args], {
    input,
    stdio: ["pipe", "pipe", "inherit"],
    encoding: "utf8",
  });
const psql = (sqlText) =>
  docker(
    [
      "exec",
      "-T",
      "db",
      "psql",
      "-U",
      "izgi",
      "-d",
      "izgi_sandbox",
      "-v",
      "ON_ERROR_STOP=1",
      "-qtA",
    ],
    sqlText,
  ).trim();

docker(["up", "-d"]);
// İlk açılışta Postgres geçici bir sunucu da başlatır; TCP yanıtı gerçek sunucuyu gösterir.
for (let i = 0; ; i++) {
  try {
    docker([
      "exec",
      "-T",
      "db",
      "pg_isready",
      "-h",
      "127.0.0.1",
      "-U",
      "izgi",
      "-d",
      "izgi_sandbox",
    ]);
    break;
  } catch (error) {
    if (i >= 60) throw error;
    await new Promise((r) => setTimeout(r, 1000));
  }
}

if (psql("SELECT to_regclass('public.organizations') IS NULL") === "t") {
  // Parola komut satırına değil, stdin'e gider; değer onaltılıktır.
  psql(`DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'izgi_app') THEN CREATE ROLE izgi_app; END IF;
  END $$;
  ALTER ROLE izgi_app LOGIN PASSWORD '${process.env.SANDBOX_APP_DB_PASSWORD}';`);
  for (const file of readdirSync(migrations)
    .filter((f) => /^000[1-4]_.*\.sql$/.test(f))
    .sort()) {
    psql(readFileSync(`${migrations}${file}`, "utf8"));
    process.stdout.write(`uygulandı: ${file}\n`);
  }
  // Sahte kuruluş ve hat. Numara uydurmadır; gerçek hat numarası yazılmaz.
  psql(`INSERT INTO organizations (id, name) VALUES ('00000000-0000-4000-8000-000000000001', 'Sandbox');
    INSERT INTO channels (id, organization_id, type, phone_e164, display_name, status)
    VALUES ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001',
            'qr_session', '+10000000000', 'Test hattı', 'sandbox');`);
}
// 0005 (ADR-013, ürün sahibi onayı 2026-12-08): var olan veriye dokunmadan bir kez uygulanır.
if (psql("SELECT to_regclass('public.user_credentials') IS NULL") === "t") {
  psql(readFileSync(`${migrations}0005_sandbox_auth_lines.sql`, "utf8"));
  process.stdout.write("uygulandı: 0005_sandbox_auth_lines.sql\n");
}
// 0006 (ADR-014/015, K38, ürün sahibi onayı 2026-12-10): yalnız yeni tablo ekler, bir kez uygulanır.
if (psql("SELECT to_regclass('public.chat_notes') IS NULL") === "t") {
  psql(readFileSync(`${migrations}0006_sandbox_notlar_etiket_zoho.sql`, "utf8"));
  process.stdout.write("uygulandı: 0006_sandbox_notlar_etiket_zoho.sql\n");
}
// 0007 (ADR-015, ürün sahibi kararı 2026-12-10): notlar silinmez; UPDATE yetkisi varsa bir kez geri alınır.
if (psql("SELECT has_column_privilege('izgi_app', 'chat_notes', 'deleted_at', 'UPDATE')") === "t") {
  psql(readFileSync(`${migrations}0007_sandbox_not_silinmez.sql`, "utf8"));
  process.stdout.write("uygulandı: 0007_sandbox_not_silinmez.sql\n");
}
// Var olan tek hat "default" WAHA oturumudur.
psql(`UPDATE channels SET session_name = 'default'
  WHERE id = '00000000-0000-4000-8000-000000000002' AND session_name IS NULL`);
process.stdout.write("Sandbox hazır.\n");
