/*
 * Kopukluk aralıklarının sohbet akışındaki yeri. Bağımlılık yok: hem sunucu hem arayüz kullanır.
 */

export interface Gap {
  from: string;
  /** null: kopukluk sürüyor. */
  to: string | null;
  /** line: hat bağlı değildi; panel: panel kapalıydı. */
  kind: "line" | "panel";
}

/** Sohbet akışında ayırıcı: aralık, mesajların arasına düşen ilk konuma konur. */
export interface GapMark {
  gap: Gap;
  /** Ayırıcıdan hemen önceki mesajın sırası; -1: ilk mesajdan önce. */
  after: number;
}

/**
 * Aralığı (from) mesaj zamanlarına göre yerleştirir. Mesajlar eskiden yeniye sıralıdır.
 * Yalnız görüntülenen mesaj aralığını kesen veya ondan sonra başlayan açık aralıklar gösterilir.
 */
export function placeGaps(sentAt: string[], gaps: Gap[]): GapMark[] {
  if (sentAt.length === 0) return [];
  const first = Date.parse(sentAt[0]!);
  return gaps
    .filter((g) => (g.to ? Date.parse(g.to) : Infinity) >= first)
    .map((gap) => {
      const from = Date.parse(gap.from);
      let after = -1;
      sentAt.forEach((t, i) => {
        if (Date.parse(t) <= from) after = i;
      });
      return { gap, after };
    })
    .sort((a, b) => a.after - b.after || Date.parse(a.gap.from) - Date.parse(b.gap.from));
}
