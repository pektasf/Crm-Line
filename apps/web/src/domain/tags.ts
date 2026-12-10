/** Etiket ve hazır yanıt hesapları (saf; ekrandan bağımsız). */
import type { CannedView, TagColor, TagView } from "../../../sandbox/src/api-types.js";

export const TAG_COLORS: [TagColor, string][] = [
  ["green", "Yeşil"],
  ["blue", "Mavi"],
  ["amber", "Sarı"],
  ["red", "Kırmızı"],
  ["violet", "Mor"],
  ["gray", "Gri"],
];

/** Sohbetin etiketleri, kuruluş etiket listesinin sırasıyla; arşivlenmiş kimlik düşer. */
export function tagsOf(tagIds: string[], all: TagView[]): TagView[] {
  return all.filter((t) => tagIds.includes(t.id));
}

/**
 * Yanıt kutusu "/" ile başlayıp boşluk içermiyorsa seçici açılır; döndürülen, "/" sonrası
 * aranan metindir. Aksi hâlde null (normal mesaj).
 */
export function slashQuery(draft: string): string | null {
  return /^\/\S*$/.test(draft) ? draft.slice(1) : null;
}

export function matchCanned(list: CannedView[], query: string): CannedView[] {
  const needle = query.trim().toLocaleLowerCase("tr");
  return list.filter((c) => !needle || c.title.toLocaleLowerCase("tr").includes(needle));
}
