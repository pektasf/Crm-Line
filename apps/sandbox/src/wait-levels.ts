/*
 * Bekleme eşikleri (K38): 15 dk uyarı, 60 dk kritik. Sunucu ve arayüz aynı sabitleri kullanır
 * (apps/web/src/domain/follow.ts buradan okur). Görsel eşiktir; SLA kuralı veya bildirim değildir.
 */
export const WARN_MINUTES = 15;
export const CRITICAL_MINUTES = 60;

export type WaitLevel = "fresh" | "late" | "overdue";

export const waitLevel = (minutes: number): WaitLevel =>
  minutes >= CRITICAL_MINUTES ? "overdue" : minutes >= WARN_MINUTES ? "late" : "fresh";

/** Başlangıçtan bu yana geçen tam dakika; telefon saati ileriyse eksi çıkmaz. */
export const minutesSince = (since: Date | string, now = Date.now()): number =>
  Math.max(0, Math.floor((now - new Date(since).getTime()) / 60_000));
