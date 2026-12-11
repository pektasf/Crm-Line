// K40 / ADR-018: deneme Zoho hesabında Leads alanlarını doğrular (yalnız OKUR, hiçbir şey yazmaz).
// Yazdırılanlar: dil, tedavi benzeri alanlar, Lead_Status, Lead_Source ve Company için api_name,
// tür, zorunluluk ve seçim listesi değerleri; kodun göndereceği değerlerden eksik olanlar.
// Belirteç: önce panelden bağlanan (DB, şifreli), yoksa ZOHO_REFRESH_TOKEN. ASLA yazdırılmaz.
// Kullanım (depo kökünden, insan çalıştırır): node apps/sandbox/scripts/zoho-alanlar.mjs
import { createDecipheriv } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import pg from "pg";

// process.loadEnvFile var olanı ezmez: .env.local önce okunur, böylece kök .env'den önceliklidir.
for (const file of ["../.env.local", "../../../.env"]) {
  const path = fileURLToPath(new URL(file, import.meta.url));
  if (existsSync(path)) process.loadEnvFile(path);
}

const TLD = "(com|eu|in|com\\.au|jp|com\\.cn|sa|ca)";
const ACCOUNTS = new RegExp(`^accounts\\.(zoho\\.${TLD}|zohocloud\\.ca)$`);
const API = new RegExp(`^(www|sandbox|developer)\\.zohoapis\\.${TLD}$`);

/** zoho.ts ile aynı kural: https, portsuz, resmî Zoho host'u. */
function official(value, host, name) {
  const url = new URL(value ?? "");
  if (url.protocol !== "https:" || url.port || !host.test(url.hostname)) {
    throw new Error(`${name} resmî Zoho adresi değil.`);
  }
  return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
}

/** crypto.ts ile aynı biçim: v1:<iv>:<etiket>:<şifreli>. */
function decrypt(stored, key) {
  const [version, iv, tag, data] = stored.split(":");
  if (version !== "v1" || !iv || !tag || data === undefined) throw new Error("unknown_format");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"), {
    authTagLength: 16,
  });
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString();
}

async function fromDb() {
  const password = process.env.SANDBOX_APP_DB_PASSWORD;
  const key = process.env.SANDBOX_CONTENT_KEY;
  if (!password || !key) return null;
  const client = new pg.Client({
    host: "127.0.0.1",
    port: 55440,
    database: "izgi_sandbox",
    user: "izgi_app",
    password,
  });
  try {
    await client.connect();
    const { rows } = await client.query(
      `SELECT refresh_token_enc AS enc, accounts_base AS accounts, api_base AS api
       FROM zoho_connection LIMIT 1`,
    );
    if (!rows[0]) return null;
    return {
      token: decrypt(rows[0].enc, Buffer.from(key, "base64")),
      accounts: rows[0].accounts,
      api: rows[0].api,
    };
  } catch (error) {
    process.stdout.write(`DB'den bağlantı okunamadı (${error.code ?? error.name}); env denenir.\n`);
    return null;
  } finally {
    await client.end().catch(() => {});
  }
}

const saved = await fromDb();
const refresh = saved?.token ?? process.env.ZOHO_REFRESH_TOKEN?.trim();
if (!refresh)
  throw new Error("Zoho bağlantısı yok: panelden bağlanın veya ZOHO_REFRESH_TOKEN verin.");
const accounts = official(
  saved?.accounts ?? process.env.ZOHO_ACCOUNTS_BASE,
  ACCOUNTS,
  "ZOHO_ACCOUNTS_BASE",
);
const api = official(saved?.api ?? process.env.ZOHO_API_BASE, API, "ZOHO_API_BASE");
const { ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET } = process.env;
if (!ZOHO_CLIENT_ID || !ZOHO_CLIENT_SECRET) throw new Error("ZOHO_CLIENT_ID/SECRET gerekli.");

const tokenRes = await fetch(`${accounts}/oauth/v2/token`, {
  method: "POST",
  body: new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refresh,
    client_id: ZOHO_CLIENT_ID,
    client_secret: ZOHO_CLIENT_SECRET,
  }),
  redirect: "error",
  signal: AbortSignal.timeout(20_000),
});
const tokenBody = await tokenRes.json().catch(() => ({}));
if (typeof tokenBody.access_token !== "string") {
  const reason = /^[a-z_]{1,40}$/.test(tokenBody.error ?? "") ? tokenBody.error : tokenRes.status;
  // process.exit Windows'ta açık fetch bağlantısıyla çöküyor (zoho-token.mjs): hata fırlatılır.
  throw new Error(`Erişim belirteci alınamadı: ${reason}`);
}

// docs/api/v8/field-meta.html: GET /settings/fields?module=Leads (ZohoCRM.settings.fields.READ).
const res = await fetch(`${api}/settings/fields?module=Leads`, {
  headers: { Authorization: `Zoho-oauthtoken ${tokenBody.access_token}` },
  redirect: "error",
  signal: AbortSignal.timeout(20_000),
});
const body = await res.json().catch(() => ({}));
if (!res.ok || !Array.isArray(body.fields)) {
  const code = /^[A-Za-z_]{1,60}$/.test(body.code ?? "") ? body.code : `http_${res.status}`;
  throw new Error(`Alanlar okunamadı: ${code}`);
}

// Kodun göndereceği değerler (lead-profile.ts ile aynı tutulmalı).
const LANGUAGES = `Arabic Bosnian Czech Danish Dutch English Finnish French German Greek Hungarian
  Italian Norwegian Polish Portuguese Russian Spanish Swedish Turkish Ukrainian`.split(/\s+/);
const TREATMENTS = [
  "Zirconium",
  "Veneers",
  "Implant",
  "Root Canal",
  "Teeth whitening",
  "Extraction",
  "Partial Treatment",
];
const env = (k, d) => process.env[k]?.trim() ?? d;
const languageField = env("ZOHO_FIELD_LANGUAGE", "Languages");
const treatmentField = env("ZOHO_FIELD_TREATMENT", "");
const expected = {
  [languageField]: LANGUAGES,
  Lead_Status: [env("ZOHO_LEAD_STATUS_NEW", "Yeni Başvuru")],
  Lead_Source: [env("ZOHO_LEAD_SOURCE", "Whatsapp")],
  ...(treatmentField && { [treatmentField]: TREATMENTS }),
};

const wanted = (f) =>
  ["Company", "Lead_Status", "Lead_Source", languageField, treatmentField].includes(f.api_name) ||
  /tedavi|treatment|ilgilen|language|dil/i.test(`${f.api_name} ${f.field_label ?? ""}`);

const fields = body.fields.filter(wanted);
if (fields.length === 0) process.stdout.write("Eşleşen alan yok.\n");
for (const f of fields) {
  process.stdout.write(
    `\n${f.api_name}  (etiket: ${f.field_label ?? "?"}, tür: ${f.data_type ?? "?"}, ` +
      `sistem zorunlu: ${f.system_mandatory === true ? "evet" : "hayır"})\n`,
  );
  const values = Array.isArray(f.pick_list_values) ? f.pick_list_values : [];
  // [DOĞRULANACAK] Değer anahtarı: actual_value / display_value (ikisi de yazdırılır).
  const actual = values.map((v) => String(v.actual_value ?? v.display_value ?? ""));
  if (values.length > 0) {
    process.stdout.write(
      `  seçenekler: ${values
        .map((v) =>
          v.display_value && v.display_value !== v.actual_value
            ? `${v.actual_value} (görünen: ${v.display_value})`
            : String(v.actual_value ?? v.display_value),
        )
        .join(" | ")}\n`,
    );
  }
  const need = expected[f.api_name];
  if (need && values.length > 0) {
    const missing = need.filter((v) => !actual.includes(v));
    process.stdout.write(
      missing.length ? `  EKSİK (kod bunları gönderebilir): ${missing.join(", ")}\n` : "  tamam\n",
    );
  }
}
for (const name of Object.keys(expected)) {
  if (!body.fields.some((f) => f.api_name === name)) {
    process.stdout.write(`\nUYARI: ${name} alanı Leads modülünde yok (env ile düzeltin).\n`);
  }
}
process.stdout.write(
  "\nNot: Zoho belgesine göre bu uç düzene (layout) özgü zorunluluk ve seçenekleri içermeyebilir;\n" +
    "Company'nin zorunlu olup olmadığını CRM ayarlarındaki Leads düzeninden de kontrol edin.\n",
);
