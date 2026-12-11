/*
 * Bellek içi sıklık sınırı (ADR-021 madde 8): aynı anahtar pencere içinde bir kez geçer.
 * Yeniden başlatmada sıfırlanır (kabul edilen sınır).
 */
export interface Throttle {
  /** true: bu çağrı geçti ve pencere başladı; false: pencere içinde tekrar. */
  allow(key: string): boolean;
}

const MAX_KEYS = 10_000;

export function createThrottle(windowMs: number, now: () => number = Date.now): Throttle {
  const last = new Map<string, number>();
  return {
    allow(key) {
      const at = now();
      const prev = last.get(key);
      if (prev !== undefined && at - prev < windowMs) return false;
      if (last.size >= MAX_KEYS) {
        for (const [k, t] of last) if (at - t >= windowMs) last.delete(k);
        if (last.size >= MAX_KEYS) last.clear();
      }
      last.set(key, at);
      return true;
    },
  };
}
