/**
 * Tuvalde iç notların mesajlar arasındaki yeri (yalnız gösterim). Dönüş: `messages.length + 1`
 * yuva; yuva i, i. mesajdan önce gösterilecek notlardır, son yuva son mesajdan sonrakiler.
 * Not, zamanı kendisinden sonraki ilk mesajdan önceye yerleşir; eşit zamanda mesajdan sonra.
 * Girdi sıraları korunur (notlar ve mesajlar zaman sırasıyla gelir).
 */
export function noteSlots<N extends { createdAt: string }>(
  messageTimes: readonly string[],
  notes: readonly N[],
): N[][] {
  const slots: N[][] = Array.from({ length: messageTimes.length + 1 }, () => []);
  const times = messageTimes.map((t) => Date.parse(t));
  for (const note of notes) {
    const at = Date.parse(note.createdAt);
    const index = times.findIndex((t) => t > at);
    slots[index < 0 ? times.length : index]!.push(note);
  }
  return slots;
}
