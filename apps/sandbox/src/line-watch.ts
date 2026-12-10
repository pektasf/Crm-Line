/*
 * Kopukluk işareti (Faz B): hattın bağlantısının kesik kaldığı ve panelin kapalı olduğu
 * aralıklar. Yeni tablo gerekmez: durum geçişleri json-file ile kalıcıdır (data/line-gaps.json).
 * Aralık "mesaj alınmamış olabilir" demektir; kayıp kanıtı değildir, tamamlama (backfill)
 * sonradan doldurmuş olabilir. Numara veya mesaj yazılmaz.
 */
import type { Gap } from "./gap-marks.js";
import type { JsonFile } from "./json-file.js";

export type { Gap };

export const CONNECTED = "WORKING";
/** Gözlem bu kadar aralıksız gelmediyse panel kapalıydı sayılır. */
export const PANEL_DOWN_MS = 3 * 60_000;
const KEEP_MS = 30 * 24 * 3_600_000;
const MAX_GAPS = 100;

interface LineRecord {
  status: string;
  /** Hat en az bir kez bağlandı mı: hiç bağlanmamış hat için aralık açılmaz. */
  everConnected: boolean;
  seenAt: string;
  gaps: Gap[];
}
export type LineWatchState = Record<string, LineRecord>;

export interface LineWatch {
  /** Hattın güncel durumunu işler; durum ve zaman damgası kalıcıdır. */
  observe(lineId: string, status: string): void;
  /** Yeniden eskiye değil, eskiden yeniye. */
  gaps(lineId: string): Gap[];
}

export function createLineWatch(
  file: JsonFile<LineWatchState>,
  now: () => Date = () => new Date(),
): LineWatch {
  const state = file.load();

  return {
    observe(lineId, status) {
      const at = now();
      const iso = at.toISOString();
      const rec: LineRecord = state[lineId] ?? {
        status,
        everConnected: false,
        seenAt: iso,
        gaps: [],
      };
      const open = rec.gaps.find((g) => g.to === null);
      const wasUp = rec.status === CONNECTED;
      const isUp = status === CONNECTED;

      // Panel kapalıyken geçen süre: bağlıysa o aralıkta mesaj kaçmış olabilir.
      if (
        rec.everConnected &&
        isUp &&
        !open &&
        wasUp &&
        at.getTime() - Date.parse(rec.seenAt) > PANEL_DOWN_MS
      ) {
        rec.gaps.push({ from: rec.seenAt, to: iso, kind: "panel" });
      }
      if (isUp) {
        rec.everConnected = true;
        if (open) open.to = iso;
      } else if (rec.everConnected && !open) {
        // Panel kapalıyken kopmuş olabilir: başlangıç son görülen andır.
        const from =
          wasUp && at.getTime() - Date.parse(rec.seenAt) > PANEL_DOWN_MS ? rec.seenAt : iso;
        rec.gaps.push({ from, to: null, kind: "line" });
      }

      rec.status = status;
      rec.seenAt = iso;
      rec.gaps = rec.gaps
        .filter((g) => at.getTime() - Date.parse(g.to ?? g.from) < KEEP_MS)
        .slice(-MAX_GAPS);
      state[lineId] = rec;
      file.save(state);
    },

    gaps: (lineId) => state[lineId]?.gaps.map((g) => ({ ...g })) ?? [],
  };
}
