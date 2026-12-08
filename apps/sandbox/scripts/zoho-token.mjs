// Self Client "Generate Code" kodunu yenileme anahtarına çevirir ve apps/sandbox/.env.local'a yazar.
// Anahtar ekrana basılmaz. İnsan çalıştırır; kök .env değiştirilmez.
import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

const rootEnv = fileURLToPath(new URL("../../../.env", import.meta.url));
const localEnv = fileURLToPath(new URL("../.env.local", import.meta.url));
process.loadEnvFile(rootEnv);

const { ZOHO_ACCOUNTS_BASE, ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET } = process.env;
if (!ZOHO_ACCOUNTS_BASE || !ZOHO_CLIENT_ID || !ZOHO_CLIENT_SECRET) {
  throw new Error(
    "Kök .env içinde ZOHO_ACCOUNTS_BASE, ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET gerekli.",
  );
}
const base = new URL(ZOHO_ACCOUNTS_BASE);
if (
  base.protocol !== "https:" ||
  base.port !== "" ||
  !/^accounts\.(zoho\.(com|eu|in|com\.au|jp|com\.cn|sa|ca)|zohocloud\.ca)$/.test(base.hostname)
) {
  throw new Error("ZOHO_ACCOUNTS_BASE resmî Zoho adresi değil.");
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
const code = (await rl.question("Zoho'da üretilen kodu yapıştırın ve Enter: ")).trim();
rl.close();

const res = await fetch(`${base.origin}/oauth/v2/token`, {
  method: "POST",
  body: new URLSearchParams({
    grant_type: "authorization_code",
    client_id: ZOHO_CLIENT_ID,
    client_secret: ZOHO_CLIENT_SECRET,
    code,
  }),
  redirect: "error",
  signal: AbortSignal.timeout(20_000),
});
const body = await res.json().catch(() => ({}));
if (typeof body.refresh_token !== "string") {
  const reason = /^[a-z_]{1,40}$/.test(body.error ?? "") ? body.error : `http_${res.status}`;
  // Host sır değildir; kodun üretildiği konsolla aynı veri merkezinde olmalı.
  process.stdout.write(`Anahtar alınamadı: ${reason} (istek gönderilen adres: ${base.hostname})
`);
  // process.exit Windows'ta açık fetch bağlantısıyla çöküyor.
  process.exitCode = 1;
} else {
  const kept = readFileSync(localEnv, "utf8")
    .split("\n")
    .filter((line) => line && !line.startsWith("ZOHO_REFRESH_TOKEN="));
  writeFileSync(localEnv, `${[...kept, `ZOHO_REFRESH_TOKEN=${body.refresh_token}`].join("\n")}\n`);
  process.stdout.write("Yeni anahtar kaydedildi. Paneli yeniden başlatın.\n");
}
