import {
  ZohoPermanentError,
  ZohoRateLimitError,
  ZohoTransientError,
  type ZohoNotesApi,
} from "./zoho-client.js";

/** K5: mesajın Zoho karşılığı 30 dk özet Not'tur. */
export const NOTE_WINDOW_MS = 30 * 60_000;

/** K4: hasta modülü Leads veya Contacts olabilir. */
export const SUPPORTED_ZOHO_MODULES: ReadonlySet<string> = new Set(["Leads", "Contacts"]);

/**
 * zoho_sync_jobs.status değerleri (ürün sahibi onayı, 2026-12-03; şemada
 * CHECK yok). pending: bekliyor / yeniden denenecek, running: alındı,
 * done: tamamlandı, dead: kalıcı hata veya deneme sınırı.
 */
export type ZohoSyncJobStatus = "pending" | "running" | "done" | "dead";

export interface ClaimedNoteJob {
  id: string;
  organizationId: string;
  chatId: string;
  attempts: number;
  /** Pencere başlangıcı: [createdAt, createdAt + 30 dk). */
  createdAt: Date;
}

export interface NoteTarget {
  zohoModule: string;
  zohoId: string;
}

export interface WindowSummaryRow {
  direction: "in" | "out";
  messageType: string;
  count: number;
  mediaCount: number;
  firstSentAt: Date;
  lastSentAt: Date;
}

export interface NoteJobStore {
  /** Vadesi gelen pending ve süresi (lease) dolmuş running işleri running yapar. */
  claimDueNoteJobs(input: { limit: number; leaseSeconds: number }): Promise<ClaimedNoteJob[]>;
  /** Sohbetin güncel hasta bağlantısının Zoho kaydı; yoksa null. */
  findNoteTarget(input: { organizationId: string; chatId: string }): Promise<NoteTarget | null>;
  /** messages.created_at ∈ [from, to) olan mesajların sayımı; içerik okunmaz. */
  summarizeWindow(input: {
    organizationId: string;
    chatId: string;
    from: Date;
    to: Date;
  }): Promise<WindowSummaryRow[]>;
  completeJob(input: { id: string; zohoRef: string | null }): Promise<void>;
  rescheduleJob(input: {
    id: string;
    attempts: number;
    nextAttemptAt: Date;
    lastError: string | null;
  }): Promise<void>;
  killJob(input: { id: string; attempts: number; lastError: string }): Promise<void>;
}

export interface BackoffOptions {
  baseMs: number;
  maxMs: number;
}

/** attempts: bu hatayla birlikte yapılmış deneme sayısı (>= 1). */
export function backoffDelayMs(attempts: number, options: BackoffOptions): number {
  const exponent = Math.min(Math.max(attempts - 1, 0), 30);
  return Math.min(options.maxMs, options.baseMs * 2 ** exponent);
}

const TIME_ZONE = "Europe/Istanbul";

function parts(date: Date) {
  const map = Object.fromEntries(
    new Intl.DateTimeFormat("tr-TR", {
      timeZone: TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${map.day}.${map.month}.${map.year}`, time: `${map.hour}:${map.minute}` };
}

function directionLine(label: string, rows: WindowSummaryRow[]): string {
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  if (total === 0) return `${label}: 0 mesaj`;
  const byType = new Map<string, number>();
  for (const r of rows) byType.set(r.messageType, (byType.get(r.messageType) ?? 0) + r.count);
  const detail = [...byType.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([type, n]) => `${type}: ${n}`)
    .join(", ");
  return `${label}: ${total} mesaj (${detail})`;
}

/**
 * Not yalnızca metadata taşır (ürün sahibi onayı, 2026-12-03): mesaj metni
 * Zoho'ya gitmez; messages.content zaten yazılmıyor (ADR-004).
 */
export function buildNoteContent(input: {
  chatId: string;
  from: Date;
  to: Date;
  rows: WindowSummaryRow[];
}): { title: string; content: string } {
  const from = parts(input.from);
  const to = parts(input.to);
  const incoming = input.rows.filter((r) => r.direction === "in");
  const outgoing = input.rows.filter((r) => r.direction === "out");
  const media = input.rows.reduce((sum, r) => sum + r.mediaCount, 0);
  const first = new Date(Math.min(...input.rows.map((r) => r.firstSentAt.getTime())));
  const last = new Date(Math.max(...input.rows.map((r) => r.lastSentAt.getTime())));

  const content = [
    "WhatsApp yazışma özeti (izgi)",
    `Pencere: ${from.date} ${from.time} – ${to.time} (${TIME_ZONE})`,
    directionLine("Gelen", incoming),
    directionLine("Giden", outgoing),
    `Medya: ${media} dosya (platformda saklanır)`,
    `İlk / son mesaj: ${parts(first).time} / ${parts(last).time}`,
    `Sohbet: ${input.chatId}`,
    "Mesaj içerikleri platformda tutulur; bu not yalnızca özet bilgidir.",
  ].join("\n");

  return { title: `WhatsApp özeti ${from.date} ${from.time}–${to.time}`, content };
}

export interface RunNoteJobsDeps {
  store: NoteJobStore;
  zoho: ZohoNotesApi;
  now: () => Date;
  batchSize: number;
  leaseSeconds: number;
  maxAttempts: number;
  backoff: BackoffOptions;
  /** Hasta bağlantısı olmayan sohbet için yeniden bakma aralığı. */
  noTargetRetryMs: number;
}

export interface RunNoteJobsResult {
  claimed: number;
  done: number;
  retried: number;
  dead: number;
  /** Deneme sayılmadan ertelenen (pencere açık, bağlantı yok, 429 sırası). */
  waiting: number;
}

/** last_error'a yalnızca kod yazılır; hata mesajı kişisel veri taşıyabilir. */
function errorCode(error: unknown): string {
  if (error instanceof ZohoRateLimitError) return "rate_limited";
  if (error instanceof ZohoPermanentError) return `zoho_${error.code}`;
  if (error instanceof ZohoTransientError) return error.code;
  return error instanceof Error ? error.name : "unknown";
}

/**
 * Vadesi gelen upsert_note işlerini sırayla işler (K5). Zoho 429 dönerse
 * turdaki kalan işler denenmeden aynı zamana ertelenir.
 */
export async function runNoteJobs(deps: RunNoteJobsDeps): Promise<RunNoteJobsResult> {
  const { store } = deps;
  const jobs = await store.claimDueNoteJobs({
    limit: deps.batchSize,
    leaseSeconds: deps.leaseSeconds,
  });
  const result: RunNoteJobsResult = {
    claimed: jobs.length,
    done: 0,
    retried: 0,
    dead: 0,
    waiting: 0,
  };
  let rateLimitedUntil: Date | null = null;

  for (const job of jobs) {
    try {
      if (rateLimitedUntil) {
        await store.rescheduleJob({
          id: job.id,
          attempts: job.attempts,
          nextAttemptAt: rateLimitedUntil,
          lastError: "rate_limited",
        });
        result.waiting++;
        continue;
      }
      const outcome = await processJob(deps, job);
      if (outcome.kind === "rate_limited") rateLimitedUntil = outcome.until;
      result[outcome.counter]++;
    } catch {
      // Durum yazılamadıysa iş running kalır; lease dolunca yeniden alınır.
    }
  }
  return result;
}

type JobOutcome =
  | { kind: "ok"; counter: "done" | "retried" | "dead" | "waiting" }
  | { kind: "rate_limited"; counter: "retried" | "dead"; until: Date };

async function processJob(deps: RunNoteJobsDeps, job: ClaimedNoteJob): Promise<JobOutcome> {
  const { store } = deps;
  const now = deps.now();
  const windowEnd = new Date(job.createdAt.getTime() + NOTE_WINDOW_MS);

  if (now < windowEnd) {
    await store.rescheduleJob({
      id: job.id,
      attempts: job.attempts,
      nextAttemptAt: windowEnd,
      lastError: null,
    });
    return { kind: "ok", counter: "waiting" };
  }

  try {
    const target = await store.findNoteTarget({
      organizationId: job.organizationId,
      chatId: job.chatId,
    });
    if (!target) {
      await store.rescheduleJob({
        id: job.id,
        attempts: job.attempts,
        nextAttemptAt: new Date(now.getTime() + deps.noTargetRetryMs),
        lastError: "no_patient_link",
      });
      return { kind: "ok", counter: "waiting" };
    }
    if (!SUPPORTED_ZOHO_MODULES.has(target.zohoModule)) {
      await store.killJob({ id: job.id, attempts: job.attempts, lastError: "unsupported_module" });
      return { kind: "ok", counter: "dead" };
    }

    const rows = await store.summarizeWindow({
      organizationId: job.organizationId,
      chatId: job.chatId,
      from: job.createdAt,
      to: windowEnd,
    });
    if (rows.length === 0) {
      await store.completeJob({ id: job.id, zohoRef: null });
      return { kind: "ok", counter: "done" };
    }

    const note = buildNoteContent({ chatId: job.chatId, from: job.createdAt, to: windowEnd, rows });
    const { noteId } = await deps.zoho.createNote({
      module: target.zohoModule,
      recordId: target.zohoId,
      ...note,
    });
    await store.completeJob({ id: job.id, zohoRef: noteId });
    return { kind: "ok", counter: "done" };
  } catch (error) {
    const attempts = job.attempts + 1;
    const lastError = errorCode(error);
    const rateLimited = error instanceof ZohoRateLimitError;

    if (error instanceof ZohoPermanentError || attempts >= deps.maxAttempts) {
      await store.killJob({ id: job.id, attempts, lastError });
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
    await store.rescheduleJob({ id: job.id, attempts, nextAttemptAt, lastError });
    return rateLimited
      ? { kind: "rate_limited", counter: "retried", until: nextAttemptAt }
      : { kind: "ok", counter: "retried" };
  }
}
