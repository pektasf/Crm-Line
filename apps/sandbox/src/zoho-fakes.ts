/* Yalnız testler için: bellekte sahte Zoho bağlantı deposu (gerçek veri yok). */
import type { ConnectionRow, ZohoConnectionStore } from "./zoho-connection-store.js";

export function fakeConnectionStore(admins: string[] = ["yonetici"]) {
  let row: ConnectionRow | null = null;
  const states = new Map<string, { userId: string; expiresAt: number; used: boolean }>();
  let time = 0;
  const store: ZohoConnectionStore = {
    get: async () => row,
    save: async (r) => {
      row = {
        ...r,
        connectedByName: "Sahte Yönetici",
        connectedAt: new Date(Date.UTC(2026, 0, 1)),
        lastError: null,
        lastErrorAt: null,
      };
    },
    remove: async () => {
      const had = row !== null;
      row = null;
      return had;
    },
    setError: async (code) => {
      if (row) row = { ...row, lastError: code, lastErrorAt: new Date(Date.UTC(2026, 0, 2)) };
    },
    createState: async (hash, userId, ttl) => {
      states.set(hash, { userId, expiresAt: time + ttl * 1000, used: false });
    },
    consumeState: async (hash) => {
      const s = states.get(hash);
      if (!s || s.used || time >= s.expiresAt) return null;
      s.used = true;
      return s.userId;
    },
    isAdmin: async (id) => admins.includes(id),
  };
  return {
    store,
    states,
    row: () => row,
    advance: (ms: number) => (time += ms),
  };
}
