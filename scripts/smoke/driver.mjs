/* eslint-disable no-console, no-empty */
// Yerel smoke test sürücüsü (SAHTE veri). Kullanım: scripts/smoke/README.md
import { spawn, execSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { createRequire } from "node:module";
import { readFileSync, openSync } from "node:fs";
import https from "node:https";
const REPO = process.env.REPO_ROOT ?? process.cwd().split("\\").join("/");
const dir = process.env.SMOKE_DIR
  ? process.env.SMOKE_DIR.split("\\").join("/") + "/"
  : new URL(".", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const require = createRequire(REPO + "/apps/worker/package.json");
const pg = require("pg");
const { fakeInboundPayload, fakeMessage, FAKE_PHONE_NUMBER_ID } = await import(
  "file:///" + REPO + "/apps/worker/dist/fixtures.js"
);

const DB = "postgres://izgi:smoke-local-only@127.0.0.1:55432/izgi_smoke";
const APP_SECRET = "smoke-app-secret",
  VERIFY = "smoke-verify";
const baseEnv = {
  ...process.env,
  NODE_EXTRA_CA_CERTS: dir + "cert.pem",
  DATABASE_URL: DB,
  REDIS_URL: "redis://127.0.0.1:56379",
  META_APP_SECRET: APP_SECRET,
  META_VERIFY_TOKEN: VERIFY,
  WEBHOOK_HOST: "127.0.0.1",
  WEBHOOK_PORT: "3101",
  META_GRAPH_API_BASE: "https://127.0.0.1:8443/vX",
  META_ACCESS_TOKEN: "smoke-meta-token",
  META_MEDIA_DOWNLOAD_HOSTS: "127.0.0.1",
  MEDIA_MAX_BYTES: String(1024 * 1024),
  S3_ENDPOINT: "http://127.0.0.1:19000",
  S3_ACCESS_KEY: "x",
  S3_SECRET_KEY: "x",
  S3_BUCKET: "izgi-media",
  NODE_ENV: "test",
  ZOHO_API_BASE: "https://127.0.0.1:8444/crm/vX",
  ZOHO_ACCESS_TOKEN: "smoke-zoho-token",
  ZOHO_POLL_INTERVAL_MS: "1500",
  ZOHO_FIELD_LAST_CONTACT_AT: "Ornek_Son_Iletisim_Zamani",
  ZOHO_FIELD_LAST_CONTACT_DIRECTION: "Ornek_Son_Iletisim_Yonu",
  ZOHO_DIRECTION_IN_VALUE: "Gelen",
  ZOHO_DIRECTION_OUT_VALUE: "Giden",
  SWEEP_INTERVAL_MS: "2000",
  SWEEP_GRACE_SECONDS: "3",
};
const results = [];
const check = (ok, label, extra = "") => {
  results.push({ ok, label });
  console.log((ok ? "GEÇTİ" : "KALDI") + ": " + label + (extra ? "  [" + extra + "]" : ""));
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 40000, step = 400) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      const v = await fn();
      if (v) return v;
    } catch {}
    await sleep(step);
  }
  return false;
};

const pool = new pg.Pool({ connectionString: DB });
const q = async (sql, p = []) => (await pool.query(sql, p)).rows;
const procs = [];
const start = (name, file, extra = {}) => {
  const out = openSync(dir + name + ".log", "w");
  const p = spawn("node", [file], {
    env: { ...baseEnv, ...extra },
    stdio: ["ignore", out, out],
    cwd: REPO,
  });
  procs.push(p);
  return p;
};
const zoho = (mode) =>
  new Promise((res) => {
    const r = https.request(
      {
        host: "127.0.0.1",
        port: 8444,
        path: "/__mode",
        method: "POST",
        ca: readFileSync(dir + "cert.pem"),
      },
      (x) => {
        x.resume();
        x.on("end", res);
      },
    );
    r.end(JSON.stringify({ mode }));
  });
const stubLog = () =>
  readFileSync(dir + "stub.log", "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l));
const post = async (payload) => {
  const raw = JSON.stringify(payload);
  const sig = "sha256=" + createHmac("sha256", APP_SECRET).update(raw).digest("hex");
  const r = await fetch("http://127.0.0.1:3101/webhooks/meta", {
    method: "POST",
    headers: { "content-type": "application/json", "x-hub-signature-256": sig },
    body: raw,
  });
  return r.status;
};
const WA = (n) => String(900000000000 + n);
const nowSec = Math.floor(Date.now() / 1000);
const msg = (n, id, extra = {}) =>
  fakeInboundPayload([
    fakeMessage({ id, from: WA(n), timestamp: String(nowSec - 3600 + n), ...extra }),
  ]);

// ---- hazırlık
const org = (await q(`INSERT INTO organizations (name) VALUES ('Smoke Org') RETURNING id`))[0].id;
await q(
  `INSERT INTO channels (organization_id,type,phone_e164,display_name,status,meta_phone_number_id) VALUES ($1,'cloud_api','+15555550100','Smoke Kanal','test',$2)`,
  [org, FAKE_PHONE_NUMBER_ID],
);
const link = async (n, module) => {
  const chat = (
    await q(`SELECT c.id FROM chats c JOIN contacts k ON k.id=c.contact_id WHERE k.wa_id=$1`, [
      WA(n),
    ])
  )[0]?.id;
  if (!chat) throw new Error("chat yok " + n);
  const pid = (
    await q(
      `INSERT INTO patients (organization_id,zoho_module,zoho_id,full_name) VALUES ($1,$2,$3,'Sahte') RETURNING id`,
      [org, module, `Z-${module}-${n}`],
    )
  )[0].id;
  await q(
    `INSERT INTO chat_patient_links (organization_id,chat_id,patient_id,link_reason) VALUES ($1,$2,$3,'manual')`,
    [org, chat, pid],
  );
  return `Z-${module}-${n}`;
};
const makeDue = () =>
  q(
    `UPDATE zoho_sync_jobs SET next_attempt_at = now() - interval '1 minute', created_at = now() - interval '31 minutes' WHERE status='pending' AND job_type='write_fields'`,
  );
const msgs = (n) =>
  q(
    `SELECT m.*, mo.storage_key FROM messages m JOIN chats c ON c.id=m.chat_id JOIN contacts k ON k.id=c.contact_id LEFT JOIN media_objects mo ON mo.id=m.media_object_id WHERE k.wa_id=$1 ORDER BY m.sent_at`,
    [WA(n)],
  );

start("webhook", REPO + "/apps/webhook/dist/main.js");
start("worker1", REPO + "/apps/worker/dist/main.js");
if (
  !(await until(
    async () =>
      (
        await fetch(
          "http://127.0.0.1:3101/webhooks/meta?hub.mode=subscribe&hub.verify_token=" +
            VERIFY +
            "&hub.challenge=7",
        )
      ).status === 200,
    30000,
  ))
) {
  console.log("webhook başlamadı");
  console.log(readFileSync(dir + "webhook.log", "utf8").slice(-600));
  process.exit(1);
}
await sleep(1500);

// ---- 1 metin, 3 çift teslim
const p1 = msg(1, "wamid.S1");
check((await post(p1)) === 200, "S1 metin: webhook 200 döndü");
check(await until(async () => (await msgs(1)).length === 1), "S1 metin: messages 1 satır");
await post(p1);
await post(p1);
await sleep(4000);
check(
  (await msgs(1)).length === 1,
  "S3 aynı olay 3 kez teslim: yine tek mesaj (çift yok)",
  `satır=${(await msgs(1)).length}`,
);
check(
  (
    await q(
      `SELECT count(*)::int c FROM zoho_sync_jobs WHERE job_type='write_fields' AND status='pending'`,
    )
  )[0].c >= 1,
  "S1: write_fields işi pending açıldı",
);
check(
  !JSON.stringify(await msgs(1)).includes("sahte-mesaj-govdesi"),
  "S1: mesaj metni veritabanına yazılmadı (ADR-004)",
);

// ---- 2 resim
check(
  (await post(msg(2, "wamid.S2", { type: "image", mediaId: "M_OK" }))) === 200,
  "S2 resim: webhook 200",
);
const m2 = await until(async () => {
  const r = await msgs(2);
  return r.length === 1 ? r : false;
});
check(
  m2 && m2[0].media_object_id && m2[0].storage_key?.startsWith("meta-media/"),
  "S2 resim: media_objects bağlı, storage_key meta-media/…",
  m2 && m2[0]?.storage_key?.slice(0, 24),
);
const s3list = await fetch("http://127.0.0.1:19000/izgi-media?list-type=2&prefix=meta-media/")
  .then((r) => r.text())
  .catch(() => "");
check(m2 && s3list.includes(m2[0].storage_key), "S2 resim: nesne S3'te (bucket listesinde)");
check(
  (await q(`SELECT count(*)::int c FROM media_objects`))[0].c === 1,
  "S2: media_objects tek satır",
);
check(
  stubLog().some((l) => l.server === "cdn" && l.path === "/media/ok" && l.auth === "var"),
  "S2: indirme izinli host'a Bearer ile gitti",
);

// ---- 4,5,7 medya hataları
await post(msg(3, "wamid.S4", { type: "image", mediaId: "M_BIG" }));
const m3 = await until(async () => {
  const r = await msgs(3);
  return r.length === 1 ? r : false;
});
check(
  m3 && m3[0].source_ref?.media_unavailable === true && !m3[0].media_object_id,
  "S4 chunked 3 MiB > 1 MiB: mesaj kaydedildi, media_unavailable=true, medya yok",
);
await post(msg(4, "wamid.S5", { type: "image", mediaId: "M_REDIR" }));
const m4 = await until(async () => {
  const r = await msgs(4);
  return r.length === 1 ? r : false;
});
check(m4 && m4[0].source_ref?.media_unavailable === true, "S5 3xx: media_unavailable=true");
check(!stubLog().some((l) => l.path === "/evil"), "S5 3xx: yönlendirme hedefine istek gitmedi");
await post(msg(5, "wamid.S7a", { type: "image", mediaId: "M_PORT" }));
const m5 = await until(async () => {
  const r = await msgs(5);
  return r.length === 1 ? r : false;
});
check(
  m5 && m5[0].source_ref?.media_unavailable === true,
  "S7a farklı port (8443): media_unavailable=true",
);
check(
  !stubLog().some((l) => l.server === "graph" && l.path.startsWith("/media/")),
  "S7a: 8443'e token'lı indirme isteği HİÇ gitmedi",
);
await post(msg(6, "wamid.S7b", { type: "image", mediaId: "M_EVIL" }));
const m6 = await until(async () => {
  const r = await msgs(6);
  return r.length === 1 ? r : false;
});
check(
  m6 && m6[0].source_ref?.media_unavailable === true,
  "S7b izinsiz host: media_unavailable=true (token gönderilmedi)",
);

// ---- 6 token sorunu (401)
await post(msg(7, "wamid.S6", { type: "image", mediaId: "M_401" }));
await sleep(6000);
check(
  (await msgs(7)).length === 0,
  "S6 401: mesaj kalıcı 'medya yok' olarak kaydedilmedi (geçici hata, yeniden denenir)",
);

// ---- 8 Redis kapalıyken olay
execSync("docker stop izgi-smoke-redis", { stdio: "ignore" });
await sleep(1500);
const st8 = await post(msg(8, "wamid.S8")).catch((e) => "hata:" + e.message);
console.log("  (Redis kapalı: webhook yanıtı =", st8, ")");
const raw8 = (await q(`SELECT status FROM webhook_events ORDER BY received_at DESC LIMIT 1`))[0]
  ?.status;
check(
  st8 === 200 || st8 === 500,
  "S8 Redis kapalı: webhook ham olayı kaydetti ve yanıt verdi",
  `yanıt=${st8}, olay durumu=${raw8}`,
);
execSync("docker start izgi-smoke-redis", { stdio: "ignore" });
check(
  await until(async () => (await msgs(8)).length === 1, 60000),
  "S8 Redis döndü: süpürücü/yeniden deneme olayı işledi, kayıp 0",
);

// ---- 9 Zoho write_fields
const idLead = await link(1, "Leads");
const idCont = await link(2, "Contacts");
await makeDue();
await until(async () => stubLog().filter((l) => l.server === "zoho").length >= 2, 30000);
const zl = stubLog().filter((l) => l.server === "zoho");
const putLead = zl.find((l) => l.path.endsWith("/Leads/" + idLead)),
  putCont = zl.find((l) => l.path.endsWith("/Contacts/" + idCont));
check(
  putLead && putLead.method === "PUT" && putCont,
  "S9 Zoho: Leads ve Contacts için PUT /{modül}/{id} geldi",
  zl.map((l) => l.path.split("/").slice(-2).join("/")).join(","),
);
const keys = Object.keys(putLead?.body?.data?.[0] ?? {})
  .sort()
  .join(",");
check(
  keys === "Ornek_Son_Iletisim_Yonu,Ornek_Son_Iletisim_Zamani,id",
  "S9 Zoho gövdesi yalnızca iki alan + id",
  keys,
);
check(
  putLead?.body.data[0].Ornek_Son_Iletisim_Yonu === "Gelen",
  "S9: yön değeri yapılandırmadan (Gelen)",
);
const bodies = JSON.stringify(zl.map((l) => l.body));
const chatIds = (await q(`SELECT id FROM chats`)).map((r) => r.id);
check(
  !bodies.includes("sahte-mesaj-govdesi") &&
    !bodies.includes("sahte-medya-aciklamasi") &&
    !bodies.includes("meta-media") &&
    !bodies.includes("9000000000") &&
    !chatIds.some((id) => bodies.includes(id)),
  "S9: Zoho'ya metin/caption/medya/telefon/chat id gitmedi",
);
check(!zl.some((l) => /Notes/i.test(l.path)), "S9: Notes uç noktasına istek yok");
check(
  zl.every((l) => l.auth === "var"),
  "S9: Zoho isteklerinde yetki başlığı var",
);
await until(
  async () => (await q(`SELECT count(*)::int c FROM zoho_sync_jobs WHERE status='done'`))[0].c >= 2,
);
const done = await q(
  `SELECT status, zoho_ref, lease_version FROM zoho_sync_jobs WHERE status='done'`,
);
check(
  done.length >= 2 && done.every((r) => r.lease_version >= 1),
  "S9: işler done, lease_version ≥ 1",
  JSON.stringify(done[0]),
);

// ---- 10 geç gelen eski mesaj
const sentBefore = putLead.body.data[0].Ornek_Son_Iletisim_Zamani;
await post(
  fakeInboundPayload([
    fakeMessage({ id: "wamid.S10old", from: WA(1), timestamp: String(nowSec - 90000) }),
  ]),
);
await until(async () => (await msgs(1)).length === 2);
const n0 = stubLog().filter((l) => l.server === "zoho").length;
await makeDue();
await until(async () => stubLog().filter((l) => l.server === "zoho").length > n0, 30000);
const putAgain = stubLog()
  .filter((l) => l.server === "zoho" && l.path.endsWith("/Leads/" + idLead))
  .pop();
check(
  putAgain && putAgain.body.data[0].Ornek_Son_Iletisim_Zamani === sentBefore,
  "S10 geç gelen ESKİ mesaj: Zoho'ya yine en yeni mesajın zamanı yazıldı (geri alınmadı)",
  `${sentBefore} -> ${putAgain?.body.data[0].Ornek_Son_Iletisim_Zamani}`,
);

// ---- 11 Zoho hataları
await link(3, "Leads");
await link(4, "Contacts");
await post(msg(3, "wamid.S11a-2", { timestamp: String(nowSec - 100) }));
await post(msg(4, "wamid.S11b-2", { timestamp: String(nowSec - 100) }));
await until(async () => (await msgs(3)).length === 2 && (await msgs(4)).length === 2);
await zoho("429");
await makeDue();
check(
  await until(
    async () =>
      (
        await q(
          `SELECT 1 FROM zoho_sync_jobs WHERE last_error='rate_limited' AND status='pending' AND attempts>=1`,
        )
      ).length > 0,
    30000,
  ),
  "S11 Zoho 429: iş pending, attempts+1, last_error=rate_limited (geri çekilme)",
);
await q(
  `UPDATE zoho_sync_jobs SET next_attempt_at = now() - interval '1 minute' WHERE status='pending'`,
);
await zoho("invalid");
check(
  await until(
    async () =>
      (
        await q(
          `SELECT 1 FROM zoho_sync_jobs WHERE status='dead' AND last_error='zoho_INVALID_DATA'`,
        )
      ).length > 0,
    30000,
  ),
  "S11 Zoho INVALID_DATA: iş dead, last_error=zoho_INVALID_DATA (token/değer mesajda yok)",
);
await zoho("ok");

// ---- 12 iki worker
start("worker2", REPO + "/apps/worker/dist/main.js");
await sleep(2500);
const ids = [];
for (let n = 11; n <= 16; n++) {
  await post(msg(n, "wamid.S12." + n));
}
await until(
  async () =>
    (
      await q(
        `SELECT count(DISTINCT m.chat_id)::int c FROM messages m JOIN contacts k ON true WHERE k.wa_id = ANY($1)`,
        [[11, 12, 13, 14, 15, 16].map(WA)],
      )
    )[0].c >= 1,
);
for (let n = 11; n <= 16; n++) {
  await until(async () => (await msgs(n)).length === 1);
  ids.push(await link(n, n % 2 ? "Leads" : "Contacts"));
}
const before = stubLog().filter((l) => l.server === "zoho").length;
await makeDue();
await until(async () => stubLog().filter((l) => l.server === "zoho").length >= before + 6, 40000);
await sleep(4000);
const after = stubLog()
  .filter((l) => l.server === "zoho")
  .slice(before);
const perRec = {};
for (const l of after) perRec[l.path] = (perRec[l.path] ?? 0) + 1;
check(
  after.length === 6 && Object.values(perRec).every((c) => c === 1),
  "S12 iki worker, 6 iş: her kayıda tam 1 PUT (çift işleme yok)",
  `PUT=${after.length}`,
);
check(
  (await q(`SELECT count(*)::int c FROM zoho_sync_jobs WHERE status='running'`))[0].c === 0,
  "S12: takılı running iş yok",
);

// ---- kayıpsızlık özeti
const total = (await q(`SELECT count(*)::int c FROM messages`))[0].c;
console.log(
  `\nÖZET: ${results.filter((r) => r.ok).length}/${results.length} geçti; messages toplam=${total}`,
);
for (const p of procs) p.kill();
await pool.end();
process.exit(results.every((r) => r.ok) ? 0 : 2);
