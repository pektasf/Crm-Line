import type { ZohoFieldMapping } from "./zoho-field-sync.js";

export interface WorkerConfig {
  databaseUrl: string;
  redisUrl: string;
  concurrency: number;
  sweepIntervalMs: number;
  sweepGraceSeconds: number;
  sweepBatchSize: number;
}

function required(env: NodeJS.ProcessEnv, key: string): string {
  const value = env[key]?.trim();
  // Hata mesajına yalnızca değişken adı yazılır, değer asla.
  if (!value) throw new Error(`${key} tanımlı değil.`);
  return value;
}

function positiveInt(env: NodeJS.ProcessEnv, key: string, fallback: number): number {
  const raw = env[key]?.trim();
  const value = raw ? Number(raw) : fallback;
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${key} pozitif bir tam sayı olmalı.`);
  }
  return value;
}

/** Ortam değişkenlerinden worker ayarlarını okur ve doğrular. */
export function readWorkerConfig(env: NodeJS.ProcessEnv = process.env): WorkerConfig {
  return {
    databaseUrl: required(env, "DATABASE_URL"),
    redisUrl: required(env, "REDIS_URL"),
    concurrency: positiveInt(env, "WORKER_CONCURRENCY", 5),
    sweepIntervalMs: positiveInt(env, "SWEEP_INTERVAL_MS", 30_000),
    sweepGraceSeconds: positiveInt(env, "SWEEP_GRACE_SECONDS", 60),
    sweepBatchSize: positiveInt(env, "SWEEP_BATCH_SIZE", 100),
  };
}

function bool(env: NodeJS.ProcessEnv, key: string, fallback: boolean): boolean {
  const raw = env[key]?.trim();
  if (!raw) return fallback;
  if (raw === "true") return true;
  if (raw === "false") return false;
  throw new Error(`${key} true veya false olmalı.`);
}

/** Token taşıyan dış API tabanı yalnızca https olabilir. */
function httpsUrl(env: NodeJS.ProcessEnv, key: string): string {
  const value = required(env, key);
  if (!value.startsWith("https://")) throw new Error(`${key} https ile başlamalı.`);
  return value;
}

/** Yalnızca origin: https, userinfo/port/yol/sorgu yok. Geçersizse null. */
function parseOrigin(value: string): URL | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const bare = url.pathname === "/" && url.search === "" && url.hash === "";
  if (url.protocol !== "https:" || url.username || url.password || url.port || !bare) return null;
  return url;
}

/**
 * Zoho CRM API host'ları (access token Authorization başlığıyla buraya gider).
 * Doküman örnekleri: www.zohoapis.com, sandbox.zohoapis.{domain}, developer.zohoapis.{domain}
 * (v8 access-refresh sayfası, okundu 2026-12-05). [DOĞRULANACAK] sa/ca/Türkiye
 * alan adları; gerekirse ZOHO_API_ALLOWED_HOSTS ile açıkça eklenir.
 */
const ZOHO_API_DOMAINS = ["com", "eu", "in", "com.au", "jp", "com.cn", "sa", "ca"];
const ZOHO_API_HOSTS: readonly string[] = ["www", "sandbox", "developer"].flatMap((prefix) =>
  ZOHO_API_DOMAINS.map((d) => `${prefix}.zohoapis.${d}`),
);

/**
 * Fail-closed: yalnızca NODE_ENV (kırpılıp küçük harfe çevrilmiş) development veya test ise true.
 * Tanımsız/bilinmeyen değer = üretim gibi davranılır.
 */
function isDevOrTest(env: NodeJS.ProcessEnv): boolean {
  const mode = (env.NODE_ENV ?? "").trim().toLowerCase();
  return mode === "development" || mode === "test";
}

/**
 * Virgülle ayrılmış, joker içermeyen tam host adları (isteğe bağlı genişletme listesi).
 * Token bu host'lara gider: IP adresi, joker ve genel son ek (com.au, co.uk) reddedilir
 * (hata, yapılandırma hatasını sessizce yutmaz). Geçersiz biçimli girdi de hata verir (sessizce atılmaz).
 */
function extraHosts(env: NodeJS.ProcessEnv, key: string): string[] {
  const hosts = (env[key] ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter((h) => h.length > 0);
  // İstisna: dev/test'te 127.0.0.1 (yerel stub/smoke).
  const loopbackOk = (h: string) => h === "127.0.0.1" && isDevOrTest(env);
  if (
    hosts.some(
      (h) => !loopbackOk(h) && (h.includes("*") || /^[0-9.]+$/.test(h) || PUBLIC_SUFFIXES.has(h)),
    )
  ) {
    throw new Error(`${key} IP adresi, joker veya genel son ek içeremez; tam host adı verin.`);
  }
  const valid = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
  if (!hosts.every((h) => loopbackOk(h) || valid.test(h))) {
    throw new Error(
      `${key} geçersiz biçimli host içeriyor; tam host adı verin (ör. www.zohoapis.example.test).`,
    );
  }
  return hosts;
}

/** Zoho CRM API tabanı: https, izinli host, userinfo yok (yol serbest: /crm/v8). */
function zohoApiBase(env: NodeJS.ProcessEnv, key: string): string {
  const value = httpsUrl(env, key);
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${key} geçerli bir URL olmalı.`);
  }
  // Loopback: yerel stub/smoke (token internete çıkmaz); port yalnızca orada serbest.
  // Yalnızca development/test'te ve yalnızca 127.0.0.1 (localhost DNS ile başka IP'ye çözülebilir).
  const loopback = isDevOrTest(env) && url.hostname === "127.0.0.1";
  if (
    !loopback &&
    ![...ZOHO_API_HOSTS, ...extraHosts(env, "ZOHO_API_ALLOWED_HOSTS")].includes(url.hostname)
  ) {
    throw new Error(
      `${key} izinli bir Zoho API adresi olmalı (ör. https://www.zohoapis.eu/crm/v8).`,
    );
  }
  if (
    url.username ||
    url.password ||
    (url.port && !loopback) ||
    url.search ||
    url.hash ||
    value.includes("\\")
  ) {
    throw new Error(`${key} userinfo, port, sorgu, fragment veya ters eğik çizgi içeremez.`);
  }
  // Ham girdi değil ayrıştırılmış biçim döner (küçük harf host, sondaki eğik çizgi atılır).
  return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
}

/**
 * Dokümandaki hesaplar adresleri (access-refresh sayfası, okundu 2026-12-05).
 * [DOĞRULANACAK] Türkiye veri merkezi dokümanda yok; gerekirse
 * ZOHO_ACCOUNTS_ALLOWED_HOSTS ile açıkça eklenir (varsayılan listeyi genişletir).
 */
const ZOHO_ACCOUNTS_HOSTS: readonly string[] = [
  "accounts.zoho.com",
  "accounts.zoho.eu",
  "accounts.zoho.in",
  "accounts.zoho.com.au",
  "accounts.zoho.jp",
  "accounts.zoho.com.cn",
  "accounts.zoho.sa",
  "accounts.zohocloud.ca",
];

/** Client secret ve refresh token bu adrese gider: yalnızca izinli host. */
function zohoAccountsBase(env: NodeJS.ProcessEnv, key: string): string {
  const raw = required(env, key);
  const url = parseOrigin(raw);
  const extra = extraHosts(env, "ZOHO_ACCOUNTS_ALLOWED_HOSTS");
  if (!url || ![...ZOHO_ACCOUNTS_HOSTS, ...extra].includes(url.hostname)) {
    throw new Error(
      `${key} izinli bir Zoho hesaplar adresi olmalı (https, port/userinfo/yol yok).`,
    );
  }
  return url.origin;
}

/** Joker tabanı olamayacak yaygın genel son ekler (tam liste değildir; tam Public Suffix List için karar bekliyor). */
const PUBLIC_SUFFIXES: ReadonlySet<string> = new Set([
  "co.uk",
  "org.uk",
  "ac.uk",
  "gov.uk",
  "com.au",
  "net.au",
  "org.au",
  "co.jp",
  "or.jp",
  "com.cn",
  "net.cn",
  "org.cn",
  "com.tr",
  "org.tr",
  "net.tr",
  "co.in",
  "net.in",
  "org.in",
  "co.za",
  "com.br",
  "com.mx",
  "co.nz",
  // Paylaşımlı barındırma/bulut alanları (PSL özel bölümü): joker, alanın tüm kiracılarına
  // token gönderirdi. Liste tam değildir; tam PSL için karar bekliyor (docs/takip.md T-19).
  "github.io",
  "githubusercontent.com",
  "cloudfront.net",
  "amazonaws.com",
  "s3.amazonaws.com",
  "elasticbeanstalk.com",
  "azurewebsites.net",
  "blob.core.windows.net",
  "appspot.com",
  "web.app",
  "firebaseapp.com",
  "vercel.app",
  "netlify.app",
  "pages.dev",
  "workers.dev",
  "herokuapp.com",
  "blogspot.com",
  "wordpress.com",
  "myshopify.com",
]);

/** Virgülle ayrılmış host listesi: "host" veya "*.alanadi"; şema/yol/port yok. */
function hostList(env: NodeJS.ProcessEnv, key: string): string[] {
  const hosts = required(env, key)
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter((h) => h.length > 0);
  const valid = /^(\*\.)?[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
  if (hosts.length === 0 || !hosts.every((h) => valid.test(h))) {
    throw new Error(`${key} geçerli host listesi olmalı (ör. cdn.example.test,*.example.test).`);
  }
  // Token bu host'lara gider: IP adresleri (iç ağ/metadata) ve genel son ek jokerleri (*.com) yok.
  // İstisna: 127.0.0.1 (yerel stub/smoke).
  const bad = hosts.some((h) => {
    if (h === "127.0.0.1") return false;
    if (/^[0-9.]+$/.test(h)) return true;
    if (h.startsWith("*."))
      return h.slice(2).split(".").length < 2 || PUBLIC_SUFFIXES.has(h.slice(2));
    return false;
  });
  if (bad) {
    throw new Error(`${key} IP adresi veya genel son ek jokeri (ör. *.com) içeremez.`);
  }
  return hosts;
}

/** Meta Graph API: access token Authorization başlığıyla buraya gider; tek izinli host. */
const META_GRAPH_HOST = "graph.facebook.com";

/** Meta Graph API tabanı: https, yalnızca graph.facebook.com (dev/test'te 127.0.0.1), userinfo/sorgu yok. */
function metaGraphBase(env: NodeJS.ProcessEnv, key: string): string {
  const value = httpsUrl(env, key);
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${key} geçerli bir URL olmalı.`);
  }
  const loopback = isDevOrTest(env) && url.hostname === "127.0.0.1";
  if (!loopback && url.hostname !== META_GRAPH_HOST) {
    throw new Error(
      `${key} yalnızca ${META_GRAPH_HOST} olabilir (örn. https://${META_GRAPH_HOST}/v21.0).`,
    );
  }
  if (
    url.username ||
    url.password ||
    (url.port && !loopback) ||
    url.search ||
    url.hash ||
    value.includes("\\")
  ) {
    throw new Error(`${key} userinfo, port, sorgu, fragment veya ters eğik çizgi içeremez.`);
  }
  return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
}

export interface MediaConfig {
  /** [DOĞRULANACAK] Graph API tabanı ve sürümü; varsayılan yok. */
  metaApiBase: string;
  metaAccessToken: string;
  /** [DOĞRULANACAK] Token'ın gidebileceği indirme hostları; varsayılan yok. */
  metaDownloadHosts: string[];
  maxBytes: number;
  s3: {
    endpoint: string;
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
    bucket: string;
    forcePathStyle: boolean;
    serverSideEncryption: boolean;
  };
}

/** Medya aktarımı (ADR-005): Meta Cloud API → S3/MinIO. */
export function readMediaConfig(env: NodeJS.ProcessEnv = process.env): MediaConfig {
  return {
    metaApiBase: metaGraphBase(env, "META_GRAPH_API_BASE"),
    metaAccessToken: required(env, "META_ACCESS_TOKEN"),
    metaDownloadHosts: hostList(env, "META_MEDIA_DOWNLOAD_HOSTS"),
    maxBytes: positiveInt(env, "MEDIA_MAX_BYTES", 104_857_600),
    s3: {
      endpoint: required(env, "S3_ENDPOINT"),
      // MinIO bölgeyi yok sayar; SDK bir değer ister.
      region: env.S3_REGION?.trim() || "us-east-1",
      accessKeyId: required(env, "S3_ACCESS_KEY"),
      secretAccessKey: required(env, "S3_SECRET_KEY"),
      bucket: required(env, "S3_BUCKET"),
      forcePathStyle: bool(env, "S3_FORCE_PATH_STYLE", true),
      serverSideEncryption: bool(env, "S3_SSE", false),
    },
  };
}

export type ZohoAuthConfig =
  | { kind: "static"; accessToken: string }
  | {
      kind: "oauth";
      /** Veri merkezine özgü hesaplar adresi (ör. https://accounts.zoho.eu). */
      accountsBase: string;
      clientId: string;
      clientSecret: string;
      refreshToken: string;
    };

const ZOHO_OAUTH_KEYS = [
  "ZOHO_ACCOUNTS_BASE",
  "ZOHO_CLIENT_ID",
  "ZOHO_CLIENT_SECRET",
  "ZOHO_REFRESH_TOKEN",
] as const;

/** OAuth değişkenlerinin dördü birlikte verilir; hiçbiri yoksa statik token. Karışık/eksik: hata. */
function zohoAuth(env: NodeJS.ProcessEnv): ZohoAuthConfig {
  const present = ZOHO_OAUTH_KEYS.filter((k) => env[k]?.trim());
  if (present.length > 0) {
    if (env.ZOHO_ACCESS_TOKEN?.trim()) {
      throw new Error("ZOHO_ACCESS_TOKEN ile ZOHO_REFRESH_TOKEN birlikte tanımlanamaz.");
    }
    return {
      kind: "oauth",
      accountsBase: zohoAccountsBase(env, "ZOHO_ACCOUNTS_BASE"),
      clientId: required(env, "ZOHO_CLIENT_ID"),
      clientSecret: required(env, "ZOHO_CLIENT_SECRET"),
      refreshToken: required(env, "ZOHO_REFRESH_TOKEN"),
    };
  }
  if (!isDevOrTest(env)) {
    throw new Error(
      "ZOHO_ACCESS_TOKEN yalnızca NODE_ENV=development veya test iken kullanılabilir; OAuth değişkenlerini (ZOHO_REFRESH_TOKEN vb.) tanımlayın.",
    );
  }
  return { kind: "static", accessToken: required(env, "ZOHO_ACCESS_TOKEN") };
}

export interface ZohoFieldSyncConfig {
  /** [DOĞRULANACAK] Zoho CRM API tabanı (EU/TR veri merkezi, K9). */
  apiBase: string;
  /** OAuth (refresh token) veya statik erişim token'ı (yalnızca yerel/smoke). */
  auth: ZohoAuthConfig;
  pollIntervalMs: number;
  batchSize: number;
  maxAttempts: number;
  backoffBaseMs: number;
  backoffMaxMs: number;
  leaseSeconds: number;
  /** Zoho isteği zaman aşımı; lease süresinin küçük bir kesri olmalı (çitleme güvenliği). */
  requestTimeoutMs: number;
  noTargetRetryMs: number;
  /** [DOĞRULANACAK] Alan API adları ve yön değerleri Zoho metadata'sından; varsayılan yok. */
  fields: ZohoFieldMapping;
}

/** Zoho alan API adı: harf ile başlar; harf, rakam, alt çizgi. */
function zohoFieldName(env: NodeJS.ProcessEnv, key: string): string {
  const value = required(env, key);
  if (!/^[A-Za-z][A-Za-z0-9_]{0,99}$/.test(value)) {
    throw new Error(`${key} geçerli bir Zoho alan API adı olmalı.`);
  }
  return value;
}

/** Zoho alan değeri (ör. seçenek listesi değeri): boş olmayan, kontrol karakteri içermeyen kısa metin. */
function zohoValue(env: NodeJS.ProcessEnv, key: string): string {
  const value = required(env, key);
  // eslint-disable-next-line no-control-regex
  if (value.length > 100 || /[\u0000-\u001f]/.test(value)) {
    throw new Error(`${key} geçerli bir alan değeri olmalı.`);
  }
  return value;
}

/** Zoho alan eşitleme işleyicisi (K5 revizyonu, ADR-005). */
export function readZohoFieldSyncConfig(env: NodeJS.ProcessEnv = process.env): ZohoFieldSyncConfig {
  const fields: ZohoFieldMapping = {
    lastContactAt: zohoFieldName(env, "ZOHO_FIELD_LAST_CONTACT_AT"),
    lastContactDirection: zohoFieldName(env, "ZOHO_FIELD_LAST_CONTACT_DIRECTION"),
    directionIn: zohoValue(env, "ZOHO_DIRECTION_IN_VALUE"),
    directionOut: zohoValue(env, "ZOHO_DIRECTION_OUT_VALUE"),
  };
  if (fields.lastContactAt === fields.lastContactDirection) {
    throw new Error(
      "ZOHO_FIELD_LAST_CONTACT_AT ve ZOHO_FIELD_LAST_CONTACT_DIRECTION farklı olmalı.",
    );
  }
  if (fields.directionIn === fields.directionOut) {
    throw new Error("ZOHO_DIRECTION_IN_VALUE ve ZOHO_DIRECTION_OUT_VALUE farklı olmalı.");
  }
  const requestTimeoutMs = positiveInt(env, "ZOHO_REQUEST_TIMEOUT_MS", 30_000);
  const leaseSeconds = positiveInt(env, "ZOHO_LEASE_SECONDS", 600);
  // Lease, en kötü durumda bir isteğin (zaman aşımı) birkaç katı olmalı; yoksa
  // iş istek sürerken başka worker'a geçer.
  if (leaseSeconds * 1000 < requestTimeoutMs * 4) {
    throw new Error("ZOHO_LEASE_SECONDS, ZOHO_REQUEST_TIMEOUT_MS değerinin en az 4 katı olmalı.");
  }
  return {
    apiBase: zohoApiBase(env, "ZOHO_API_BASE"),
    auth: zohoAuth(env),
    pollIntervalMs: positiveInt(env, "ZOHO_POLL_INTERVAL_MS", 60_000),
    batchSize: positiveInt(env, "ZOHO_BATCH_SIZE", 20),
    maxAttempts: positiveInt(env, "ZOHO_MAX_ATTEMPTS", 8),
    backoffBaseMs: positiveInt(env, "ZOHO_BACKOFF_BASE_MS", 60_000),
    backoffMaxMs: positiveInt(env, "ZOHO_BACKOFF_MAX_MS", 3_600_000),
    leaseSeconds,
    requestTimeoutMs,
    noTargetRetryMs: positiveInt(env, "ZOHO_NO_TARGET_RETRY_MS", 1_800_000),
    fields,
  };
}
