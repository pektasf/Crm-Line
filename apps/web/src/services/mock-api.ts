import { FIXTURE_CHATS, FIXTURE_LINES } from "../data/fixtures";
import type { Chat, Line } from "../domain/types";

export type WorkspaceData = { chats: Chat[]; lines: Line[] };

const LATENCY_MS = 420;

/**
 * Sahte servis. Gerçek ağ çağrısı yok; yalnızca yükleme/boş/hata
 * durumlarını tasarlayabilmek için gecikme taklit eder.
 */
export function loadWorkspace(signal?: AbortSignal): Promise<WorkspaceData> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (signal?.aborted) {
        reject(new DOMException("İstek iptal edildi", "AbortError"));
        return;
      }
      resolve({ chats: FIXTURE_CHATS, lines: FIXTURE_LINES });
    }, LATENCY_MS);

    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new DOMException("İstek iptal edildi", "AbortError"));
    });
  });
}
