// Kök .env dosyasına Zoho'ya bağlan için EKSİK anahtarları boş ekler (ADR-014).
// Var olan hiçbir satıra dokunmaz; değer yazdırmaz, yalnız anahtar adlarını bildirir.
// Kullanım (depo kökünden): node apps/sandbox/scripts/env-zoho.mjs
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const file = fileURLToPath(new URL("../../../.env", import.meta.url));
const text = existsSync(file) ? readFileSync(file, "utf8") : "";
const present = new Set([...text.matchAll(/^\s*([A-Z0-9_]+)\s*=/gm)].map((m) => m[1]));

const wanted = {
  ZOHO_CLIENT_ID: "",
  ZOHO_CLIENT_SECRET: "",
  ZOHO_REDIRECT_URI: "http://127.0.0.1:3100/api/zoho/callback",
  ZOHO_ACCOUNTS_BASE: "",
  ZOHO_API_BASE: "",
  ZOHO_TRIAL_LEAD_ID: "",
};
const missing = Object.entries(wanted).filter(([k]) => !present.has(k));

process.stdout.write(
  `zaten var: ${
    Object.keys(wanted)
      .filter((k) => present.has(k))
      .join(", ") || "-"
  }\n`,
);
if (missing.length === 0) {
  process.stdout.write("Eklenecek anahtar yok.\n");
} else {
  const lead = text === "" || text.endsWith("\n") ? "" : "\n";
  const block = missing.map(([k, v]) => `${k}=${v}`).join("\n");
  appendFileSync(
    file,
    `${lead}# --- Zoho'ya bağlan (ADR-014): boş olanları API Console'daki değerlerle doldur ---\n${block}\n`,
  );
  process.stdout.write(`eklendi (boş): ${missing.map(([k]) => k).join(", ")}\n`);
}
process.stdout.write(
  "Not: ZOHO_CLIENT_ID/SECRET zaten doluysa eski Self Client'ın değerleri olabilir; yenisiyle değiştirin.\n",
);
