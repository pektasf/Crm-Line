/*
 * M1: Lead'e son mesaj zamanı ve yönü (K5; biçim apps/worker/src/zoho-field-sync.ts ile aynı).
 * İşler zoho_sync_jobs'ta durur; yeniden başlatmada kaybolmaz. Mesaj metni okunmaz ve gitmez.
 */
export interface FieldMapping {
  at: string;
  direction: string;
  inValue: string;
  outValue: string;
}

export interface FieldJob {
  id: string;
  leadId: string;
  attempts: number;
  direction: "in" | "out";
  sentAt: Date;
}

export interface FieldJobStore {
  /** Vadesi gelen ve Lead'e bağlı bekleyen işleri alır; değer o anki son mesajdır. */
  claimFieldJobs(): Promise<FieldJob[]>;
  completeFieldJob(id: string): Promise<void>;
  /** retryInSeconds null ise iş bırakılır (dead). */
  failFieldJob(input: {
    id: string;
    attempts: number;
    error: string;
    retryInSeconds: number | null;
  }): Promise<void>;
}

const MAX_ATTEMPTS = 8;

/** Eşleme yoksa null (özellik kapalı); alan adları Zoho API adı biçiminde olmalı. */
export function readFieldMapping(env: NodeJS.ProcessEnv): FieldMapping | null {
  const get = (k: string) => env[k]?.trim() ?? "";
  const mapping = {
    at: get("ZOHO_FIELD_LAST_CONTACT_AT"),
    direction: get("ZOHO_FIELD_LAST_CONTACT_DIRECTION"),
    inValue: get("ZOHO_DIRECTION_IN_VALUE"),
    outValue: get("ZOHO_DIRECTION_OUT_VALUE"),
  };
  if (Object.values(mapping).some((v) => !v)) return null;
  const apiName = /^[A-Za-z][A-Za-z0-9_]{0,99}$/;
  if (!apiName.test(mapping.at) || !apiName.test(mapping.direction)) {
    throw new Error("ZOHO_FIELD_* geçerli bir Zoho alan API adı olmalı.");
  }
  return mapping;
}

export async function runFieldSync(deps: {
  store: FieldJobStore;
  update: (leadId: string, fields: Record<string, string>) => Promise<void>;
  mapping: FieldMapping;
  logError: (context: string, code: string) => void;
  /** Öğe başına, HTTP çağrısından önce sorulur (kapatma anahtarı, O2). */
  allowed?: () => boolean | Promise<boolean>;
}): Promise<void> {
  const { mapping, store } = deps;
  let stopped = false;
  for (const job of await store.claimFieldJobs()) {
    if (!stopped && deps.allowed && !(await deps.allowed())) stopped = true;
    if (stopped) {
      // Alınmış ama gönderilmeyen iş bekleyene döner; deneme hakkı tüketilmez.
      await store.failFieldJob({
        id: job.id,
        attempts: job.attempts,
        error: "durduruldu",
        retryInSeconds: 0,
      });
      continue;
    }
    try {
      await deps.update(job.leadId, {
        [mapping.at]: job.sentAt.toISOString().replace(/\.\d{3}Z$/, "+00:00"),
        [mapping.direction]: job.direction === "in" ? mapping.inValue : mapping.outValue,
      });
      await store.completeFieldJob(job.id);
    } catch (error) {
      const { name, code } = error as { name: string; code?: unknown };
      const reason = typeof code === "string" ? code : name;
      // Kimlik bilgisi hatası işin suçu değildir: deneme hakkı tüketilmez.
      const attempts =
        reason.startsWith("oauth_") || reason === "kill_switch" ? job.attempts : job.attempts + 1;
      deps.logError("zoho_alan", reason);
      await store.failFieldJob({
        id: job.id,
        attempts,
        error: reason,
        retryInSeconds: attempts >= MAX_ATTEMPTS ? null : Math.min(3600, 60 * 2 ** attempts),
      });
    }
  }
}
