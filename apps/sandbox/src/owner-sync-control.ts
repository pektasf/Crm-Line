/*
 * Zoho sahip değişimi gecikmesi (Faz B): zamanlanmış tur ve yöneticinin "şimdi eşitle" düğmesi
 * tek kapıdan geçer; tur süresi ölçülür. Zoho'dan bildirim (webhook) yolu doğrulanmadığı için
 * kullanılmaz (ADR-016: "doğrulanacak"); eşitleme yoklamadır.
 */
import { OWNER_PAGE } from "./store.js";

/** Elle eşitlemede en çok bu kadar sayfa (OWNER_PAGE × 20 sohbet); Zoho kotası korunur. */
export const MANUAL_MAX_PAGES = 20;
export const MANUAL_COOLDOWN_MS = 30_000;

export interface OwnerSyncStats {
  /** Zamanlanmış turlar arası süre. */
  intervalSec: number;
  pageSize: number;
  lastRunAt: string | null;
  /** Son tamamlanan tam turun süresi (ms) ve sayfa sayısı. */
  lastPassMs: number | null;
  lastPassPages: number | null;
  /** En kötü gecikme tahmini: sayfa × aralık (sn); henüz tam tur yoksa null. */
  worstDelaySec: number | null;
  running: boolean;
  manualAt: string | null;
}

export type SyncNowResult = "done" | "partial" | "busy" | "cooldown" | "blocked";

export interface OwnerSyncControl {
  /** Zamanlanmış turdan çağrılır: aralık dolmadıysa veya iş sürüyorsa bir şey yapmaz. */
  tick(): Promise<void>;
  syncNow(): Promise<SyncNowResult>;
  stats(): OwnerSyncStats;
}

export function createOwnerSyncControl(deps: {
  /** runOwnerSync: bir sayfa işler, sonraki imleci (tur bittiyse undefined) döndürür. */
  page: (after?: string) => Promise<string | undefined>;
  /** Kapatma anahtarı ve deneme hesabı koruması. */
  allowed: () => Promise<boolean> | boolean;
  intervalMs: number;
  now?: () => number;
}): OwnerSyncControl {
  const now = deps.now ?? Date.now;
  let running = false;
  let lastAt = 0;
  let cursor: string | undefined;
  let passStart: number | null = null;
  let passPages = 0;
  let last: { ms: number; pages: number } | null = null;
  let manualAt = 0;

  const finish = (ms: number, pages: number) => {
    last = { ms, pages };
  };

  return {
    async tick() {
      if (running || now() - lastAt < deps.intervalMs) return;
      running = true;
      lastAt = now();
      try {
        if (!(await deps.allowed())) return;
        passStart ??= now();
        passPages += 1;
        cursor = await deps.page(cursor);
        if (cursor === undefined) {
          finish(now() - passStart, passPages);
          passStart = null;
          passPages = 0;
        }
      } finally {
        running = false;
      }
    },

    async syncNow() {
      if (running) return "busy";
      if (now() - manualAt < MANUAL_COOLDOWN_MS) return "cooldown";
      running = true;
      manualAt = now();
      try {
        if (!(await deps.allowed())) return "blocked";
        const started = now();
        let after: string | undefined;
        let pages = 0;
        do {
          after = await deps.page(after);
          pages += 1;
        } while (after !== undefined && pages < MANUAL_MAX_PAGES);
        if (after === undefined) finish(now() - started, pages);
        return after === undefined ? "done" : "partial";
      } finally {
        running = false;
      }
    },

    stats: () => ({
      intervalSec: Math.round(deps.intervalMs / 1000),
      pageSize: OWNER_PAGE,
      lastRunAt: lastAt ? new Date(lastAt).toISOString() : null,
      lastPassMs: last?.ms ?? null,
      lastPassPages: last?.pages ?? null,
      worstDelaySec: last ? last.pages * Math.round(deps.intervalMs / 1000) : null,
      running,
      manualAt: manualAt ? new Date(manualAt).toISOString() : null,
    }),
  };
}
