/*
 * Lead açma günlüğü: yeniden başlatmada unutulmaz, aynı numaraya ikinci Lead açılmaz.
 * Numara saklanmaz, yalnızca anahtarlı özeti. Dosya bozuksa hata verir (Lead açılmaz).
 */
import { createHmac } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export interface Attempt {
  at: number;
  /** Zoho'nun döndürdüğü kimlik; yoksa açmanın sonucu belirsizdir. */
  leadId?: string;
}

export interface LeadLedger {
  get(phone: string): Attempt | undefined;
  put(phone: string, attempt: Attempt): void;
  remove(phone: string): void;
  countSince(time: number): number;
}

export function createLeadLedger(file?: { path: string; key: Buffer }): LeadLedger {
  const entries = new Map<string, Attempt>(
    file && existsSync(file.path)
      ? Object.entries(JSON.parse(readFileSync(file.path, "utf8")) as Record<string, Attempt>)
      : [],
  );
  const hash = (phone: string) =>
    file ? createHmac("sha256", file.key).update(phone).digest("hex") : phone;
  const save = () => {
    if (!file) return;
    mkdirSync(dirname(file.path), { recursive: true });
    writeFileSync(`${file.path}.tmp`, JSON.stringify(Object.fromEntries(entries)));
    renameSync(`${file.path}.tmp`, file.path);
  };
  return {
    get: (phone) => entries.get(hash(phone)),
    put(phone, attempt) {
      entries.set(hash(phone), attempt);
      save();
    },
    remove(phone) {
      entries.delete(hash(phone));
      save();
    },
    countSince: (time) => [...entries.values()].filter((e) => e.at > time).length,
  };
}
