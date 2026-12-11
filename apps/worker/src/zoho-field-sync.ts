import {
  ZohoPermanentError,
  ZohoRateLimitError,
  ZohoTransientError,
  type ZohoRecordsApi,
} from "./zoho-client.js";
import { ZohoAuthError } from "./zoho-token-provider.js";

/**
 * K5 (revizyon 2026-12-04): Zoho Notes yok. Yalnızca Leads/Contacts kaydında
 * "son WhatsApp iletişim zamanı" ve "son iletişim yönü" alanları güncellenir.
 * Mesaj metni, caption, medya (URL/içerik), telefon ve sohbet geçmişi Zoho'ya
 * gitmez; bu modül mesaj içeriğini okumaz bile.
 */

/** Yeni mesaj sonrası iş bu kadar bekletilir (art arda mesajları tek yazmaya indirir). */
export const FIELD_SYNC_DELAY_MS = 30 * 60_000;

/** K4: hasta modülü Leads veya Contacts olabilir. */
export const SUPPORTED_ZOHO_MODULES: ReadonlySet<string> = new Set(["Leads", "Contacts"]);

/**
 * zoho_sync_jobs.status değerleri (ürün sahibi onayı, 2026-12-03; şemada
 * CHECK yok). pending: bekliyor / yeniden denenecek, running: alındı,
 * done: tamamlandı, dead: kalıcı hata veya deneme sınırı.
 */
export type ZohoSyncJobStatus = "pending" | "running" | "done" | "dead";

/**
 * Alan API adları ve yön değerleri yapılandırmadan gelir; kodda sabit yoktur.
 * [DOĞRULANACAK] Gerçek alan adları ve seçenek değerleri Zoho metadata'sından.
 */
export interface ZohoFieldMapping {
  lastContactAt: string;
  lastContactDirection: string;
  directionIn: string;
  directionOut: string;
}

export interface ClaimedFieldSyncJob {
  id: string;
  organizationId: string;
  chatId: string;
  attempts: number;
  /** İşin açıldığı an; yalnızca bekletme (debounce) için kullanılır, değeri belirlemez. */
  createdAt: Date;
  /** Lease çitleme sürümü: bu claim'e aittir; durum yazan çağrılar bunu geri verir. */
  leaseVersion: number;
}

export interface FieldSyncTarget {
  zohoModule: string;
  zohoId: string;
}

/** Sohbetin en son mesajı: yalnızca yön ve zaman; içerik okunmaz. */
export interface LastContact {
  direction: "in" | "out";
  sentAt: Date;
}

export interface FieldSyncJobStore {
  /**
   * Vadesi gelen pending ve süresi (lease) dolmuş running işleri running yapar.
   * Aynı sohbetin işleri oluşturulma sırasıyla, birer birer alınır.
   */
  claimDueJobs(input: { limit: number; leaseSeconds: number }): Promise<ClaimedFieldSyncJob[]>;
  /** Sohbetin güncel hasta bağlantısının Zoho kaydı; yoksa null. */
  findTarget(input: { organizationId: string; chatId: string }): Promise<FieldSyncTarget | null>;
  /**
   * Çalışma anındaki en yeni mesaj: (sent_at, created_at, id) azalan sırada ilki.
   * Tüm sohbet geçmişine bakar; pencereye bağlı değildir.
   */
  findLastContact(input: { organizationId: string; chatId: string }): Promise<LastContact | null>;
  /**
   * Lease'i yeniler. false: lease kaybedildi (başka worker aldı veya iş bitti).
   */
  renewLease(input: { id: string; leaseVersion: number }): Promise<boolean>;
  /**
   * Durum yazan üç çağrı lease sürümünü doğrular; false dönerse HİÇBİR ŞEY
   * yazılmamıştır (iş başka bir worker'a geçmiştir). Eski worker, yeni
   * worker'ın sonucunu ezemez.
   */
  completeJob(input: {
    id: string;
    leaseVersion: number;
    zohoRef: string | null;
  }): Promise<boolean>;
  rescheduleJob(input: {
    id: string;
    leaseVersion: number;
    attempts: number;
    nextAttemptAt: Date;
    lastError: string | null;
  }): Promise<boolean>;
  killJob(input: {
    id: string;
    leaseVersion: number;
    attempts: number;
    lastError: string;
  }): Promise<boolean>;
}

/** İş lease'i başka worker'a geçti; bu worker'ın sonucu yazılmaz. */
class LeaseLostError extends Error {
  override name = "LeaseLostError";
}

function mustHold(applied: boolean): void {
  if (!applied) throw new LeaseLostError("lease_lost");
}

export interface BackoffOptions {
  baseMs: number;
  maxMs: number;
}

/**
 * OAuth hatasında bekleme: iş yaşının onda biri, [baseMs, maxMs] aralığında.
 * Deneme sayısı artmadığı için (T-17) üstel artış yaşla sağlanır; uzun süren
 * kesintide Zoho hesaplar sunucusu her dakika yoklanmaz.
 */
export function authRetryDelayMs(now: Date, createdAt: Date, options: BackoffOptions): number {
  const { baseMs, maxMs } = options;
  // NaN/negatif/sonsuz bekleme sıcak döngüye veya takılı işe yol açar: sessizce düzeltme, reddet.
  if (!Number.isFinite(baseMs) || !Number.isFinite(maxMs) || baseMs <= 0 || maxMs < baseMs) {
    throw new RangeError(
      "authRetryDelayMs: baseMs/maxMs sonlu, pozitif ve baseMs <= maxMs olmalı.",
    );
  }
  const rawAge = now.getTime() - createdAt.getTime();
  // Geçersiz tarih (NaN) veya saat kayması (negatif yaş) => yaş 0 => baseMs.
  const age = Number.isFinite(rawAge) ? Math.max(0, rawAge) : 0;
  return Math.min(options.maxMs, Math.max(options.baseMs, Math.floor(age / 10)));
}

/** attempts: bu hatayla birlikte yapılmış deneme sayısı (>= 1). */
export function backoffDelayMs(attempts: number, options: BackoffOptions): number {
  const exponent = Math.min(Math.max(attempts - 1, 0), 30);
  return Math.min(options.maxMs, options.baseMs * 2 ** exponent);
}

/**
 * [DOĞRULANACAK] Zoho tarih-saat alanı biçimi. ISO 8601, açık UTC ofseti
 * ("2026-12-03T07:20:00+00:00"); milisaniye ve "Z" yazılmaz.
 */
export function formatZohoDateTime(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, "+00:00");
}

/**
 * Zoho'ya gidecek tek veri: iki eşlenmiş alan. Başka hiçbir alan eklenmez
 * (telefon, sohbet kimliği, metin, caption, medya yok).
 */
export function buildFieldUpdate(
  mapping: ZohoFieldMapping,
  last: LastContact,
): Record<string, string> {
  return {
    [mapping.lastContactAt]: formatZohoDateTime(last.sentAt),
    [mapping.lastContactDirection]:
      last.direction === "in" ? mapping.directionIn : mapping.directionOut,
  };
}

export interface RunFieldSyncJobsDeps {
  store: FieldSyncJobStore;
  zoho: ZohoRecordsApi;
  mapping: ZohoFieldMapping;
  now: () => Date;
  batchSize: number;
  leaseSeconds: number;
  maxAttempts: number;
  backoff: BackoffOptions;
  /** Hasta bağlantısı olmayan sohbet için yeniden bakma aralığı. */
  noTargetRetryMs: number;
  /** Zoho çağrısı sürerken lease yenileme aralığı; lease süresinin çok altında olmalı. */
  heartbeatIntervalMs: number;
}

export interface RunFieldSyncJobsResult {
  claimed: number;
  done: number;
  retried: number;
  dead: number;
  /** Deneme sayılmadan ertelenen (bekletme süresi, bağlantı yok, 429 sırası). */
  waiting: number;
  /** Lease'i kaybedilen (başka worker'a geçen) işler; sonuçları yazılmadı. */
  leaseLost: number;
  /**
   * OAuth/kimlik bilgisi hatası nedeniyle denemesiz ertelenen işler. >0 ise
   * kimlik bilgisi (refresh token, client secret, hesaplar adresi) incelenmeli.
   */
  authBlocked: number;
}

/** last_error'a yalnızca kod yazılır; hata mesajı kişisel veri taşıyabilir. */
function errorCode(error: unknown): string {
  if (error instanceof ZohoRateLimitError) return "rate_limited";
  if (error instanceof ZohoPermanentError) return `zoho_${error.code}`;
  if (error instanceof ZohoTransientError) return error.code;
  return error instanceof Error ? error.name : "unknown";
}

/**
 * İşin lease'ine sahiplik bekçisi. Claim anında başlar ve iş (her durumda)
 * bitince durdurulur. Yenileme false dönerse ya da hata verirse (sahiplik
 * kanıtlanamıyor) lease kayıp sayılır: AbortSignal iptal edilir ve sonraki
 * her adım LeaseLostError ile kesilir.
 */
interface LeaseGuard {
  /** Zoho isteğine verilir; lease kaybında iptal olur. */
  readonly signal: AbortSignal;
  /** Lease kayıp işaretliyse LeaseLostError atar. */
  throwIfLost(): void;
  /** Zoho çağrısından hemen önce: lease_version ile atomik yenile; tutmuyorsa LeaseLostError. */
  verifyNow(): Promise<void>;
  /** Heartbeat'i durdurur; birden çok kez çağrılabilir. */
  stop(): void;
}

function startLease(deps: RunFieldSyncJobsDeps, job: ClaimedFieldSyncJob): LeaseGuard {
  const controller = new AbortController();
  let lost = false;
  let stopped = false;
  let inFlight = false;

  const markLost = () => {
    if (!lost) {
      lost = true;
      controller.abort();
    }
  };
  const renew = async (): Promise<boolean> => {
    try {
      return await deps.store.renewLease({ id: job.id, leaseVersion: job.leaseVersion });
    } catch {
      return false; // Sahiplik kanıtlanamıyor: güvenli tarafta kal.
    }
  };

  const timer = setInterval(() => {
    if (lost || stopped || inFlight) return;
    inFlight = true;
    void renew()
      .then((held) => {
        if (!held && !stopped) markLost();
      })
      .finally(() => {
        inFlight = false;
      });
  }, deps.heartbeatIntervalMs);
  timer.unref?.();

  return {
    signal: controller.signal,
    throwIfLost() {
      if (lost) throw new LeaseLostError("lease_lost");
    },
    async verifyNow() {
      if (lost) throw new LeaseLostError("lease_lost");
      if (!(await renew())) markLost();
      if (lost) throw new LeaseLostError("lease_lost");
    },
    stop() {
      stopped = true;
      clearInterval(timer);
    },
  };
}

/**
 * Vadesi gelen write_fields işlerini sırayla işler (K5). Zoho 429 dönerse
 * turdaki kalan işler denenmeden aynı zamana ertelenir.
 *
 * Eski değerin yenisini ezmemesi (zaman kuralı): değer işin açıldığı
 * pencereden değil, ÇALIŞMA ANINDA sohbetin en yeni mesajından (sent_at)
 * hesaplanır; aynı sohbetin işleri sırayla çalıştığından (claimDueJobs) geç
 * kalan eski bir iş de güncel değeri yazar, daha eski bir değeri değil.
 * Aynı değerin tekrar yazılması zararsızdır (idempotent).
 *
 * Lease: claim edilen TÜM işlerin heartbeat'i claim anında başlar (sırada
 * bekleyen iş de lease'ini korur) ve her iş bitince, hangi sonuçla olursa
 * olsun, durdurulur.
 */
export async function runFieldSyncJobs(
  deps: RunFieldSyncJobsDeps,
): Promise<RunFieldSyncJobsResult> {
  const { store } = deps;
  const jobs = await store.claimDueJobs({
    limit: deps.batchSize,
    leaseSeconds: deps.leaseSeconds,
  });
  const result: RunFieldSyncJobsResult = {
    claimed: jobs.length,
    done: 0,
    retried: 0,
    dead: 0,
    waiting: 0,
    leaseLost: 0,
    authBlocked: 0,
  };
  const leases = new Map<string, LeaseGuard>();
  for (const job of jobs) leases.set(job.id, startLease(deps, job));

  let rateLimitedUntil: Date | null = null;
  try {
    for (const job of jobs) {
      const lease = leases.get(job.id)!;
      try {
        if (rateLimitedUntil) {
          await commit(lease, () =>
            store.rescheduleJob({
              id: job.id,
              leaseVersion: job.leaseVersion,
              attempts: job.attempts,
              nextAttemptAt: rateLimitedUntil!,
              lastError: "rate_limited",
            }),
          );
          result.waiting++;
          continue;
        }
        const outcome = await processJob(deps, job, lease);
        if (outcome.kind === "rate_limited") rateLimitedUntil = outcome.until;
        result[outcome.counter]++;
      } catch (error) {
        if (error instanceof LeaseLostError) result.leaseLost++;
        // Diğer hata: durum yazılamadıysa iş running kalır; lease dolunca yeniden alınır.
      } finally {
        lease.stop();
      }
    }
  } finally {
    for (const lease of leases.values()) lease.stop();
  }
  return result;
}

/** Durum yazımı: lease kayıpsa hiç denenmez; sürüm uyuşmazsa (false) LeaseLostError. */
async function commit(lease: LeaseGuard, write: () => Promise<boolean>): Promise<void> {
  lease.throwIfLost();
  mustHold(await write());
}

type JobOutcome =
  | { kind: "ok"; counter: "done" | "retried" | "dead" | "waiting" | "authBlocked" }
  | { kind: "rate_limited"; counter: "retried" | "dead"; until: Date };

async function processJob(
  deps: RunFieldSyncJobsDeps,
  job: ClaimedFieldSyncJob,
  lease: LeaseGuard,
): Promise<JobOutcome> {
  const { store } = deps;
  const now = deps.now();
  const dueAt = new Date(job.createdAt.getTime() + FIELD_SYNC_DELAY_MS);

  if (now < dueAt) {
    await commit(lease, () =>
      store.rescheduleJob({
        id: job.id,
        leaseVersion: job.leaseVersion,
        attempts: job.attempts,
        nextAttemptAt: dueAt,
        lastError: null,
      }),
    );
    return { kind: "ok", counter: "waiting" };
  }

  try {
    const target = await store.findTarget({
      organizationId: job.organizationId,
      chatId: job.chatId,
    });
    lease.throwIfLost();
    if (!target) {
      await commit(lease, () =>
        store.rescheduleJob({
          id: job.id,
          leaseVersion: job.leaseVersion,
          attempts: job.attempts,
          nextAttemptAt: new Date(now.getTime() + deps.noTargetRetryMs),
          lastError: "no_patient_link",
        }),
      );
      return { kind: "ok", counter: "waiting" };
    }
    if (!SUPPORTED_ZOHO_MODULES.has(target.zohoModule)) {
      await commit(lease, () =>
        store.killJob({
          id: job.id,
          leaseVersion: job.leaseVersion,
          attempts: job.attempts,
          lastError: "unsupported_module",
        }),
      );
      return { kind: "ok", counter: "dead" };
    }

    const last = await store.findLastContact({
      organizationId: job.organizationId,
      chatId: job.chatId,
    });
    lease.throwIfLost();
    if (!last) {
      await commit(lease, () =>
        store.completeJob({ id: job.id, leaseVersion: job.leaseVersion, zohoRef: null }),
      );
      return { kind: "ok", counter: "done" };
    }

    // Zoho'dan hemen önce sahiplik: lease_version ile atomik yenileme. Tutmuyorsa
    // (öncül sorgular lease'i aştı, iş devredildi) istek HİÇ gönderilmez.
    await lease.verifyNow();
    const { recordId } = await deps.zoho.updateFields({
      module: target.zohoModule,
      recordId: target.zohoId,
      fields: buildFieldUpdate(deps.mapping, last),
      signal: lease.signal,
    });
    await commit(lease, () =>
      store.completeJob({ id: job.id, leaseVersion: job.leaseVersion, zohoRef: recordId }),
    );
    return { kind: "ok", counter: "done" };
  } catch (error) {
    // Lease kaybedildiyse (iptal edilen çağrı dahil) bu worker artık hiçbir durum yazmaz.
    if (error instanceof LeaseLostError) throw error;
    lease.throwIfLost();
    const lastError = errorCode(error);

    // OAuth/kimlik bilgisi hatası (iptal edilmiş refresh token, yanlış secret,
    // ağ): işin suçu değildir. Deneme hakkı tüketilmez, iş dead olmaz; sabit
    // aralıkla yeniden denenir ve sorun giderilince kendiliğinden akar (T-17).
    // T-19/B12: önek yerine sınıf; yalnız token sağlayıcısının fırlattığı hata bu yoldan geçer.
    if (error instanceof ZohoAuthError) {
      await commit(lease, () =>
        store.rescheduleJob({
          id: job.id,
          leaseVersion: job.leaseVersion,
          attempts: job.attempts,
          nextAttemptAt: new Date(
            now.getTime() + authRetryDelayMs(now, job.createdAt, deps.backoff),
          ),
          lastError,
        }),
      );
      return { kind: "ok", counter: "authBlocked" };
    }

    const attempts = job.attempts + 1;
    const rateLimited = error instanceof ZohoRateLimitError;

    if (error instanceof ZohoPermanentError || attempts >= deps.maxAttempts) {
      await commit(lease, () =>
        store.killJob({ id: job.id, leaseVersion: job.leaseVersion, attempts, lastError }),
      );
      return rateLimited
        ? {
            kind: "rate_limited",
            counter: "dead",
            until: new Date(now.getTime() + backoffDelayMs(attempts, deps.backoff)),
          }
        : { kind: "ok", counter: "dead" };
    }

    let delay = backoffDelayMs(attempts, deps.backoff);
    if (rateLimited && error.retryAfterMs !== null) delay = Math.max(delay, error.retryAfterMs);
    const nextAttemptAt = new Date(now.getTime() + delay);
    await commit(lease, () =>
      store.rescheduleJob({
        id: job.id,
        leaseVersion: job.leaseVersion,
        attempts,
        nextAttemptAt,
        lastError,
      }),
    );
    return rateLimited
      ? { kind: "rate_limited", counter: "retried", until: nextAttemptAt }
      : { kind: "ok", counter: "retried" };
  }
}
