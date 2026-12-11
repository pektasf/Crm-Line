/*
 * Hatalı deneme sınırı (login, parola değiştirme, kurulum). Bellekte tutulur; yeniden başlatmada
 * sıfırlanır (yalnız yerel sandbox). Tablo dolunca tüm kilitler silinmez (D1): önce süresi dolanlar,
 * sonra kilitli olmayanlar, en son en eski kayıt ayıklanır.
 */
export interface FailureLimiter {
  /** Anahtar şu an kilitliyse true. */
  blocked(key: string): boolean;
  fail(key: string): void;
  clear(key: string): void;
  /** Koşula uyan tüm anahtarları siler (ör. bir hesabın tüm IP'lerdeki kilidi). */
  clearWhere(match: (key: string) => boolean): void;
}

export function createFailureLimiter(options: {
  maxFailures: number;
  lockMs: number;
  maxEntries?: number;
  now: () => number;
}): FailureLimiter {
  const max = options.maxEntries ?? 1000;
  const entries = new Map<string, { count: number; until: number }>();

  const evict = () => {
    const at = options.now();
    // 1) süresi dolanlar
    for (const [key, entry] of entries) if (entry.until <= at) entries.delete(key);
    // 2) hâlâ doluysa kilitli olmayanlardan en eskiler
    for (const [key, entry] of entries) {
      if (entries.size < max) return;
      if (entry.count < options.maxFailures) entries.delete(key);
    }
    // 3) yalnız kilitliler kaldıysa en eski kilit
    for (const key of entries.keys()) {
      if (entries.size < max) return;
      entries.delete(key);
    }
  };

  return {
    blocked(key) {
      const entry = entries.get(key);
      return !!entry && entry.count >= options.maxFailures && options.now() < entry.until;
    },
    fail(key) {
      const at = options.now();
      const previous = entries.get(key);
      const count = previous && at < previous.until ? previous.count + 1 : 1;
      // Yeniden ekleme: Map sırası "en son hata"yı sona taşır.
      entries.delete(key);
      if (entries.size >= max) evict();
      entries.set(key, { count, until: at + options.lockMs });
    },
    clear: (key) => void entries.delete(key),
    clearWhere(match) {
      for (const key of [...entries.keys()]) if (match(key)) entries.delete(key);
    },
  };
}
