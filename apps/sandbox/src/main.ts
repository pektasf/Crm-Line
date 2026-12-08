import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";

import { buildApp } from "./app.js";
import { createLeadSync } from "./lead-sync.js";
import { createSender } from "./sender.js";
import { createStore } from "./store.js";
import { createWahaClient } from "./waha-client.js";
import { createZohoLeads, readZohoOptions } from "./zoho.js";

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} tanımlı değil (önce: node apps/sandbox/scripts/setup.mjs).`);
  return value;
}

const contentKey = Buffer.from(required("SANDBOX_CONTENT_KEY"), "base64");
if (contentKey.length !== 32) throw new Error("SANDBOX_CONTENT_KEY 32 bayt olmalı.");

const port = 3100;
const db = new Kysely<unknown>({
  dialect: new PostgresDialect({
    pool: new pg.Pool({
      host: "127.0.0.1",
      port: 55440,
      database: "izgi_sandbox",
      // Uygulama rolü: messages üzerinde UPDATE/DELETE yetkisi yok (ADR-002).
      user: "izgi_app",
      password: required("SANDBOX_APP_DB_PASSWORD"),
      max: 5,
    }),
  }),
});

const store = createStore(db, contentKey);
const waha = createWahaClient("http://127.0.0.1:3010", required("SANDBOX_WAHA_API_KEY"));
const logError = (context: string, code: string) =>
  process.stderr.write(`sandbox hata: ${context} ${code}
`);
// Zoho yalnızca deneme hesabı (K31). Değişkenler yoksa kapalıdır.
const zohoOptions = readZohoOptions(process.env);
const leads = zohoOptions
  ? createLeadSync({
      store,
      zoho: createZohoLeads(zohoOptions),
      phoneOf: (ref) => waha.phoneOf(ref),
      logError,
    })
  : null;

const zohoTld = zohoOptions && new URL(zohoOptions.apiBase).hostname.split("zohoapis.")[1];

const app = buildApp({
  hmacKey: required("SANDBOX_HMAC_KEY"),
  port,
  panelPassword: required("SANDBOX_PANEL_PASSWORD"),
  store,
  zohoNote: (chatId) =>
    chatId ? (leads?.note(chatId) ?? null) : leads ? null : "Zoho kapalı (anahtar yok).",
  // [DOĞRULANACAK] CRM kayıt adresi biçimi resmî belgede aranmadı.
  leadUrl: (id) =>
    zohoTld && /^[0-9]+$/.test(id) ? `https://crm.zoho.${zohoTld}/crm/tab/Leads/${id}` : null,
  sender: createSender({
    target: (chatId) => store.replyTarget(chatId),
    sendText: (ref, text) => waha.sendText(ref, text),
    logError,
  }),
  waha,
  logError,
});

// Yalnızca yerel; panel tek parolayla korunur (ADR-011).
await app.listen({ host: "127.0.0.1", port });
process.stdout.write(`Panel: http://127.0.0.1:${port} (Zoho ${leads ? "açık" : "kapalı"})\n`);
if (leads) {
  setInterval(() => void leads.run().catch((e: Error) => logError("zoho", e.name)), 10_000);
}
