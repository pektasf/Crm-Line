/** Sandbox sunucusunun uçları. Aynı kökten sunulur; oturum çerezdedir. */
import type { GapView, OpsView, UserActivityView } from "../../../sandbox/src/activity-types.js";
import type { OwnerPeriodView, StateView, User } from "../../../sandbox/src/api-types.js";

export type * from "../../../sandbox/src/api-types.js";
export type * from "../../../sandbox/src/activity-types.js";

export interface Me {
  user: User | null;
  needsSetup: boolean;
}
export interface Outcome {
  result?: string;
  message?: string;
  /** Yalnız parola sıfırlama yanıtında; bir kez gösterilir. */
  temporaryPassword?: string;
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as T;
}

/** 4xx'te de sunucunun açıklaması okunur. */
async function post(path: string, body: object = {}): Promise<Outcome & { ok: boolean }> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as Outcome;
  return { ...data, ok: res.ok };
}

export const api = {
  me: () => get<Me>("/api/me"),
  setup: (input: object) => post("/api/setup", input),
  login: (input: object) => post("/api/login", input),
  logout: () => post("/api/logout"),
  state: (chat: string | null, read: boolean) =>
    get<StateView>(
      chat ? `/api/state?${new URLSearchParams({ chat, read: read ? "1" : "0" })}` : "/api/state",
    ),
  users: () => get<User[]>("/api/users"),
  createUser: (input: object) => post("/api/users", input),
  activity: () => get<UserActivityView[]>("/api/users/activity"),
  updateUser: (id: string, patch: { name?: string; role?: "admin" | "agent" }) =>
    post("/api/users/update", { id, ...patch }),
  suspendUser: (id: string) => post("/api/users/suspend", { id }),
  enableUser: (id: string) => post("/api/users/enable", { id }),
  /** Parola verilmezse sunucu geçici parola üretir ve yanıtta döndürür. */
  resetPassword: (id: string, password?: string) =>
    post("/api/users/reset-password", { id, ...(password ? { password } : {}) }),
  changePassword: (current: string, next: string) => post("/api/password", { current, next }),
  ops: () => get<OpsView>("/api/ops"),
  setKill: async (on: boolean): Promise<OpsView> => {
    const res = await fetch("/api/kill-switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ on }),
    });
    if (!res.ok) throw new Error(String(res.status));
    return (await res.json()) as OpsView;
  },
  syncOwners: () => post("/api/owner-sync"),
  gaps: (lineId: string) => get<GapView[]>(`/api/lines/${lineId}/gaps`),
  createLine: (userId: string) => post("/api/lines", { userId }),
  connectLine: (id: string) => post("/api/lines/connect", { id }),
  disconnectLine: (id: string) => post("/api/lines/disconnect", { id }),
  setSending: (enabled: boolean) => post("/api/sending", { enabled }),
  async reply(chat: string, text: string): Promise<Outcome> {
    const res = await post("/api/reply", { chat, text });
    if (!res.ok) throw new Error("send");
    return res;
  },
  async replyFile(chat: string, file: Blob, name: string): Promise<Outcome> {
    const res = await fetch(`/api/reply-file?${new URLSearchParams({ chat, name })}`, {
      method: "POST",
      headers: { "Content-Type": file.type || "application/octet-stream" },
      body: file,
    });
    if (res.status === 413) return { message: "Dosya 16 MB sınırını aşıyor." };
    if (!res.ok) throw new Error("send");
    return (await res.json()) as Outcome;
  },
  info: (chat: string) => get<{ phone: string | null }>(`/api/chats/${chat}/info`),
  history: (chat: string) => get<OwnerPeriodView[]>(`/api/chats/${chat}/history`),
};
