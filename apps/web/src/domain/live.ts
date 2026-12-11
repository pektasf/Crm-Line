/**
 * Panel verisinin yoklama aralığı (state/use-live-state.ts). Asıl tazeleme sunucu olayıyla
 * (SSE) gelir; yoklama hat durumu ve kopan bağlantı içindir. Gizli sekmede seyrekleşir,
 * sekme görünür olunca hemen tazelenir.
 */
export const POLL_VISIBLE_MS = 15_000;
export const POLL_HIDDEN_MS = 60_000;

export const pollDelay = (hidden: boolean) => (hidden ? POLL_HIDDEN_MS : POLL_VISIBLE_MS);

/** Görünürlük değişiminde hemen tazelenmeli mi? Yalnız gizliden görünüre geçişte. */
export const reloadOnVisibility = (wasHidden: boolean, hidden: boolean) => wasHidden && !hidden;

/** Görünür sekmede mi çalışılmalı? Oturum, gönderim sınırı ve eşleme yoklamaları gizliyken durur. */
export const shouldTick = (hidden: boolean) => !hidden;
