/*
 * M0: panel veya veritabanı kapalıyken kaçan mesajlar WAHA deposundan tamamlanır.
 * WAHA belgesinde kaçan webhook'un yeniden gönderimi yok (2026-12-08). İmleç tutulmaz:
 * aynı aralık yeniden okunur, kayıtlı mesaj atlanır.
 */
import type { SandboxStore } from "./store.js";
import type { WahaClient } from "./waha-client.js";
import { parseWahaEvent, SESSION_NAME, type ChatMessage } from "./waha-event.js";

export const HISTORY_PAGE = 100;
const MAX_PAGES = 50;
const WINDOW_MS = 7 * 24 * 3_600_000;

export interface Backfill {
  /** Eşzamanlı çağrı yok sayılır. Hata fırlatmaz. */
  run(): Promise<void>;
  /** Tamamlanamayan veya kısmi kalan tamamlama; sorun yoksa null. */
  note(): string | null;
}

export function createBackfill(deps: {
  store: Pick<SandboxStore, "firstMessageAt" | "storedId" | "saveDelivery">;
  waha: Pick<WahaClient, "status" | "history" | "messageWithMedia">;
  ingest: (message: ChatMessage) => Promise<boolean>;
  logError: (context: string, code: string) => void;
  now?: () => Date;
  session?: string;
  /** Hatta henüz mesaj yoksa alt sınır: bağlantının ilk görüldüğü an (kalıcı). */
  connectedSince?: () => Date;
}): Backfill {
  const now = deps.now ?? (() => new Date());
  const session = deps.session ?? SESSION_NAME;
  let note: string | null = null;
  let running = false;

  const parse = (event: "message.any" | "message.ack", payload: unknown) => {
    try {
      return parseWahaEvent({ event, session, payload }, session);
    } catch {
      return null; // Bozuk tek kayıt diğerlerini durdurmaz.
    }
  };

  async function complete(): Promise<void> {
    // Panelin ilk kaydından eskisi alınmaz: bağlanmadan önceki yazışma içeri girmez.
    const connected = deps.connectedSince?.();
    const first = (await deps.store.firstMessageAt()) ?? connected;
    if (!first) return;
    const since = new Date(Math.max(first.getTime(), now().getTime() - WINDOW_MS));
    const sinceSeconds = Math.floor(since.getTime() / 1000);

    const found: { message: ChatMessage; payload: unknown }[] = [];
    let pages = 0;
    for (; pages < MAX_PAGES; pages++) {
      const rows = await deps.waha.history(sinceSeconds, pages * HISTORY_PAGE);
      // Belge: sayfa eksik dolsa da devam edilir; boş sayfa sondur.
      if (rows.length === 0) break;
      for (const payload of rows) {
        const parsed = parse("message.any", payload);
        if (parsed?.kind !== "message" || parsed.message.sentAt < since) continue;
        found.push({ message: parsed.message, payload });
      }
    }
    found.sort((a, b) => a.message.sentAt.getTime() - b.message.sentAt.getTime());

    for (const { message, payload } of found) {
      let storedId = await deps.store.storedId(message.messageId, message.direction);
      if (!storedId) {
        let full = message;
        if (message.media) {
          const detail = await deps.waha
            .messageWithMedia(message.chatRef, message.messageId.slice("waha:".length))
            .catch(() => null);
          const parsed = detail ? parse("message.any", detail) : null;
          if (parsed?.kind === "message") full = { ...message, media: parsed.message.media };
        }
        await deps.ingest(full);
        storedId = message.messageId;
      }
      const ack = parse("message.ack", payload);
      if (ack?.kind === "ack") await deps.store.saveDelivery(storedId, ack.status);
    }
    note =
      pages === MAX_PAGES
        ? "Eksik mesaj tamamlama kısmi kaldı (sayfa sınırı); telefonu kontrol edin."
        : null;
  }

  return {
    note: () => note,
    async run() {
      if (running) return;
      running = true;
      try {
        // Hat bağlı değilken önceki not korunur.
        if ((await deps.waha.status()) !== "WORKING") return;
        note = null;
        await complete();
      } catch (error) {
        const code = /^waha_http_\d+$/.test((error as Error).message)
          ? (error as Error).message
          : (error as Error).name;
        deps.logError("tamamlama", code);
        note = `Eksik mesajlar tamamlanamadı (${code}); yeniden denenecek.`;
      } finally {
        running = false;
      }
    },
  };
}
