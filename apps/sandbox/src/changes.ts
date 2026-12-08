/*
 * Anlık güncelleme (K36): panele yalnızca "bir şey değişti" sinyali gider; veri, yetki
 * denetimli uçlardan yeniden okunur.
 */
import type { SandboxStore } from "./store.js";

export interface Changes {
  subscribe(listener: () => void): () => void;
  notify(): void;
}

/** Art arda gelen değişiklikler tek sinyalde toplanır. */
export function createChanges(delayMs = 200): Changes {
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    notify() {
      timer ??= setTimeout(() => {
        timer = null;
        for (const listener of listeners) listener();
      }, delayMs);
    },
  };
}

/**
 * Veriyi değiştiren yazımlar sinyal üretir. markRead bilerek dışarıdadır: ekranın kendi
 * okumasıyla sonsuz yenileme döngüsü olurdu.
 */
export function notifying(store: SandboxStore, changes: Changes): SandboxStore {
  return {
    ...store,
    async save(...args) {
      const isNew = await store.save(...args);
      if (isNew) changes.notify();
      return isNew;
    },
    async saveDelivery(...args) {
      await store.saveDelivery(...args);
      changes.notify();
    },
    async linkLead(...args) {
      await store.linkLead(...args);
      changes.notify();
    },
    async setOwner(...args) {
      await store.setOwner(...args);
      changes.notify();
    },
  };
}
