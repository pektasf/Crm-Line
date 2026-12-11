import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";

import { createActivityStore, createPresence } from "./activity.js";
import { createReportsStore } from "./reports.js";
import { createAuthStore } from "./auth-store.js";
import { createAuth } from "./auth.js";
import { buildApp } from "./app.js";
import { createBackfill, type Backfill } from "./backfill.js";
import { readFieldMapping, runFieldSync } from "./field-sync.js";
import { createFirstTransfer, readTransferConfig, type TransferState } from "./first-transfer.js";
import { createChanges, notifying } from "./changes.js";
import { createIngest } from "./ingest.js";
import { jsonFile } from "./json-file.js";
import { createKillSwitch, killable, killableZoho, type KillState } from "./kill-switch.js";
import { createLeadLedger } from "./lead-ledger.js";
import { leadFieldsFor, readLeadDefaults } from "./lead-profile.js";
import { createLeadSync } from "./lead-sync.js";
import { createLineWatch, type LineWatchState } from "./line-watch.js";
import { createMediaStore } from "./media.js";
import { createOwnerSyncControl } from "./owner-sync-control.js";
import { runOwnerSync } from "./owner-sync.js";
import { createSender } from "./sender.js";
import { createNotesStore } from "./notes-store.js";
import { createStore, type ChatTarget } from "./store.js";
import { createTrialGuard } from "./trial-guard.js";
import { createWahaClient, type WahaClient } from "./waha-client.js";
import { SESSION_NAME } from "./waha-event.js";
import { createZohoLeads, readZohoConfig, ZohoError } from "./zoho.js";
import { createZohoConnection, readRedirectUri } from "./zoho-connection.js";
import { createZohoConnectionStore } from "./zoho-connection-store.js";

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

const changes = createChanges();
const store = notifying(createStore(db, contentKey), changes);
const wahaKey = required("SANDBOX_WAHA_API_KEY");
const clients = new Map<string, WahaClient>();
// Oturum başına tek istemci: profil fotoğrafı önbelleği korunur.
const waha = (session: string) => {
  let client = clients.get(session);
  if (!client) {
    client = createWahaClient("http://127.0.0.1:3010", wahaKey, fetch, session);
    clients.set(session, client);
  }
  return client;
};
const logError = (context: string, code: string) =>
  process.stderr.write(`sandbox hata: ${context} ${code}
`);
// Zoho yalnızca deneme hesabı (K31). Değişkenler yoksa kapalıdır.
// Belirteç önce DB'deki bağlantıdan (panelden "Zoho'ya bağlan", ADR-014), yoksa env'den gelir.
const zohoConfig = readZohoConfig(process.env);
const authStore = createAuthStore(db);
let guard: ReturnType<typeof createTrialGuard> | null = null;
const connection = zohoConfig
  ? createZohoConnection({
      config: zohoConfig,
      redirectUri: readRedirectUri(process.env, port),
      store: createZohoConnectionStore(db),
      key: contentKey,
      audit: (userId, action) => authStore.audit({ userId, action }),
      // Hesap değişti: deneme hesabı doğrulaması yeni belirteçle yeniden yapılır.
      onChange: () => guard?.reset(),
      logError,
    })
  : null;
const zohoOptions = zohoConfig && {
  accountsBase: zohoConfig.accountsBase,
  apiBase: zohoConfig.apiBase,
  clientId: zohoConfig.clientId,
  clientSecret: zohoConfig.clientSecret,
};
const zoho =
  zohoOptions && connection
    ? createZohoLeads({ ...zohoOptions, refreshToken: () => connection.refreshToken() })
    : null;
const dataFile = (name: string) => fileURLToPath(new URL(`../data/${name}`, import.meta.url));
// Kapatma anahtarı yeniden başlatmada korunur (K38); kopukluk aralıkları da (Faz B).
const kill = createKillSwitch(
  jsonFile<KillState>(dataFile("kill-switch.json"), { on: false, at: null }),
);
// O2: anahtar tur ortasında açılsa da Zoho'ya istek gitmez (her yöntem anahtara bağlı).
const zohoGated = zoho && killableZoho(zoho, kill);
const zohoAllowed = () => !kill.active();
const mapping = readFieldMapping(process.env);
guard =
  zoho && zohoOptions
    ? createTrialGuard({
        apiBase: zohoOptions.apiBase,
        leadId: process.env.ZOHO_TRIAL_LEAD_ID?.trim() ?? "",
        zoho,
        logError,
      })
    : null;
await connection?.refreshToken();
const media = createMediaStore({
  dir: fileURLToPath(new URL("../media/", import.meta.url)),
  key: contentKey,
  wahaBase: "http://127.0.0.1:3010",
  apiKey: required("SANDBOX_WAHA_API_KEY"),
  logError,
});
// K40: yalnız sandbox'ın YENİ açtığı Lead'e ilk gelen mesajlar Not, ilk görseller ek olarak
// bir kez yazılır (ADR-018). Var olan Lead'e ve sonradan gelen mesajlara yazım yok.
const leadDefaults = readLeadDefaults(process.env);
const firstTransfer =
  zohoGated &&
  createFirstTransfer({
    file: jsonFile<TransferState>(dataFile("first-transfer.json"), {}),
    source: store,
    zoho: zohoGated,
    readMedia: (key) => media.read(key),
    config: readTransferConfig(process.env),
    logError,
    // Öğe başına: kapatma anahtarı ve deneme hesabı doğrulaması (A5).
    allowed: async () => !kill.active() && (guard ? await guard.allowed() : false),
  });
const leads = zohoGated
  ? createLeadSync({
      store,
      zoho: zohoGated,
      allowed: zohoAllowed,
      // Dil ve tedavi hastanın ilk mesajlarından YEREL çıkarılır; metin dışarı gitmez (K40).
      leadFields: async (chatId) => {
        const { messages } = await store.firstInbound(chatId, await store.dbNow(), 3);
        const texts = messages.flatMap((m) => (m.text ? [m.text] : []));
        return leadFieldsFor(texts, leadDefaults);
      },
      onCreated: async (chatId, lead) => {
        // Sınır DB saatinden alınır (K40). Saat alınamazsa aktarım KAYBOLMASIN: uygulama saatine
        // düşülür (enqueue varsayılanı); Lead bir daha "oluşturuldu" olarak dönmeyeceği için
        // buradaki hata yutulursa ilk aktarım kalıcı olarak kaybolurdu.
        const at = await store.dbNow().catch((e: Error) => {
          logError("ilk_aktarim_saat", e.name);
          return undefined;
        });
        firstTransfer?.enqueue(chatId, lead.id, at);
      },
      phoneOf: (ref, session) => waha(session ?? SESSION_NAME).phoneOf(ref),
      ledger: createLeadLedger({
        path: fileURLToPath(new URL("../data/lead-ledger.json", import.meta.url)),
        key: contentKey,
      }),
      logError,
    })
  : null;

const zohoTld = zohoOptions && new URL(zohoOptions.apiBase).hostname.split("zohoapis.")[1];

const asset = (file: string, type: string) => ({
  type: `${type}; charset=utf-8`,
  body: readFileSync(new URL(`./web/${file}`, import.meta.url)),
});

const lineSince = jsonFile<Record<string, string>>(dataFile("line-since.json"), {});
// Kopukluk aralıkları yeniden başlatmada korunur (Faz B).
const lineWatch = createLineWatch(jsonFile<LineWatchState>(dataFile("line-gaps.json"), {}));
async function watchLines(): Promise<void> {
  for (const line of await store.lines()) {
    // WAHA'ya ulaşılamıyorsa hat bağlı sayılmaz.
    lineWatch.observe(
      line.id,
      await waha(line.session)
        .status()
        .catch(() => "UNREACHABLE"),
    );
  }
}
// Kaçan mesajlar hat başına tamamlanır.
const backfills = new Map<string, { name: string; job: Backfill }>();
async function runBackfills(): Promise<void> {
  for (const line of await store.lines()) {
    let entry = backfills.get(line.id);
    if (!entry) {
      const client = waha(line.session);
      const job = createBackfill({
        store: {
          firstMessageAt: () => store.firstMessageAt(line.id),
          storedId: (id, direction) => store.storedId(id, direction, line.id),
          saveDelivery: (id, status) => store.saveDelivery(id, status),
        },
        waha: client,
        ingest: createIngest({ store, waha: client, media, channelId: line.id }),
        session: line.session,
        logError,
        connectedSince: () => {
          const all = lineSince.load();
          const since = all[line.id] ?? new Date().toISOString();
          if (!all[line.id]) lineSince.save({ ...all, [line.id]: since });
          return new Date(since);
        },
      });
      entry = { name: line.name, job };
      backfills.set(line.id, entry);
    }
    await entry.job.run();
  }
}
const backfillNote = () =>
  [...backfills.values()]
    .flatMap(({ name, job }) => (job.note() ? [`${name}: ${job.note()}`] : []))
    .join(" · ") || null;

// Sahip eşitleme: zamanlanmış tur ve yönetici düğmesi aynı denetimden geçer (Faz B).
const ownerSeconds = Math.min(600, Math.max(30, Number(process.env.OWNER_SYNC_SECONDS) || 120));
const ownerSync =
  zohoGated && leads && guard
    ? createOwnerSyncControl({
        page: (after) =>
          runOwnerSync({ store, zoho: zohoGated, logError, allowed: zohoAllowed }, after),
        allowed: async () => !kill.active() && (await guard.allowed()),
        intervalMs: ownerSeconds * 1000,
      })
    : undefined;
const rawSender = createSender<ChatTarget>({
  target: (chatId) => store.replyTarget(chatId),
  sendText: (to, text) => waha(to.session).sendText(to.ref, text),
  sendMedia: (to, file) => waha(to.session).sendMedia(to.ref, file),
  lineOf: (to) => to.session,
  counts: jsonFile<Record<string, number[]>>(dataFile("send-counts.json"), {}),
  logError,
});
// Kapatma anahtarı açıkken gönderim kapısı kapalıdır ve açılamaz.
const sender = killable(rawSender, kill);

const app = buildApp({
  activity: createActivityStore(db),
  reports: createReportsStore(db),
  presence: createPresence(),
  kill,
  lineWatch,
  ...(ownerSync && { ownerSync }),
  media,
  backfillNote,
  firstTransfer: () =>
    firstTransfer && leads
      ? { ...firstTransfer.status(), skippedFields: leads.skippedFields() }
      : null,
  changes,
  notes: createNotesStore(db, contentKey),
  assets: new Map([
    ["/", asset("index.html", "text/html")],
    ["/app.js", asset("app.js", "text/javascript")],
    ["/app.css", asset("app.css", "text/css")],
  ]),
  hmacKey: required("SANDBOX_HMAC_KEY"),
  port,
  panelPassword: required("SANDBOX_PANEL_PASSWORD"),
  auth: createAuth(authStore),
  zoho: connection,
  trial: guard,
  store,
  zohoNote: (chatId) =>
    chatId
      ? (leads?.note(chatId) ?? null)
      : !connection
        ? "Zoho kapalı (anahtar yok)."
        : !connection.isConnected()
          ? "Zoho bağlı değil: Hatlar sayfasından bağlanın."
          : (guard?.note() ?? null),
  // [DOĞRULANACAK] CRM kayıt adresi biçimi resmî belgede aranmadı.
  leadUrl: (id) =>
    zohoTld && /^[0-9]+$/.test(id) ? `https://crm.zoho.${zohoTld}/crm/tab/Leads/${id}` : null,
  sender,
  waha,
  logError,
});

// Giriş tabloları yoksa açık bir mesajla durulur.
await authStore.hasCredentials().catch(() => {
  throw new Error("Giriş tabloları yok: önce node apps/sandbox/scripts/setup.mjs çalıştırın.");
});
if ((await store.lines()).length === 0) {
  throw new Error("Ana hat tanımsız: önce node apps/sandbox/scripts/setup.mjs çalıştırın.");
}
// Yalnızca yerel (ADR-011, ADR-013).
await app.listen({ host: "127.0.0.1", port });
process.stdout.write(`Panel: http://127.0.0.1:${port} (Zoho ${leads ? "açık" : "kapalı"})\n`);
// Açılışta ve sonra düzenli: WAHA geç hazır olsa veya veritabanı bir süre kapansa da tamamlanır.
const complete = () => void runBackfills().catch((e: Error) => logError("tamamlama", e.name));
complete();
setInterval(complete, 120_000);
const watch = () => void watchLines().catch((e: Error) => logError("hat_izleme", e.name));
watch();
setInterval(watch, 30_000);
if (leads && zohoGated) {
  if (mapping) await store.recoverFieldJobs();
  let busy = false;
  setInterval(() => {
    if (busy) return;
    busy = true;
    void (async () => {
      // Bağlantı yoksa (veya kesildiyse) hiçbir şey yapılmaz.
      await connection!.refreshToken();
      if (!connection!.isConnected()) return;
      // Kapatma anahtarı açıkken Zoho'ya hiçbir şey gitmez (K38).
      if (kill.active()) return;
      // Doğrulanmayan hesaba hiçbir şey yazılmaz.
      if (!(await guard!.allowed())) return;
      await leads.run();
      // Yeni açılan Lead'lerin ilk mesajları (K40); kalanı sonraki turda.
      await firstTransfer?.run();
      // Sahip değişikliği OWNER_SYNC_SECONDS'ta bir (varsayılan 120), 50'şerli turlarla okunur
      // (Lead başına bir istek); yönetici "şimdi eşitle" ile de tetikler.
      await ownerSync?.tick();
      if (!mapping || kill.active()) return;
      await runFieldSync({
        store,
        update: (id, fields) => zohoGated.updateLead(id, fields),
        mapping,
        logError,
        allowed: zohoAllowed,
      });
    })()
      .catch((e: Error) => {
        logError("zoho", e.name);
        if (e instanceof ZohoError) void connection!.noteFailure(e.code);
      })
      .finally(() => (busy = false));
  }, 10_000);
  process.stdout.write(`Zoho alan yazma: ${mapping ? "açık" : "kapalı (ZOHO_FIELD_* yok)"}\n`);
}
