import { useSyncExternalStore } from "react";

import { parseHash, type AppRoute } from "./route";

function subscribe(onStoreChange: () => void): () => void {
  window.addEventListener("hashchange", onStoreChange);
  return () => window.removeEventListener("hashchange", onStoreChange);
}

function getSnapshot(): string {
  return window.location.hash;
}

export function useHashRoute(): AppRoute {
  const hash = useSyncExternalStore(subscribe, getSnapshot, () => "");
  return parseHash(hash);
}

export function navigate(hash: string): void {
  if (window.location.hash === hash) return;
  window.location.hash = hash;
}

/**
 * Adresi geçmişe kayıt eklemeden değiştirir; `hashchange` tetiklenmez (görünüm aynı kalmalı).
 * Tek seferlik alt yolu (ör. `#/lines/yeni`) işlendikten sonra temizlemek için.
 */
export function replaceHash(hash: string): void {
  if (window.location.hash === hash) return;
  window.history.replaceState(window.history.state, "", hash);
}
