/** Sandbox sunucusunun uçları. Aynı kökten sunulur; oturum çerezdedir. */
import type {
  OwnerPeriodView,
  StateView,
  User,
  ZohoStatusView,
} from "../../../sandbox/src/api-types.js";

export type * from "../../../sandbox/src/api-types.js";

export interface Me {
  user: User | null;
  needsSetup: boolean;
}
export interface Outcome {
  url?: string;
  result?: string;
  message?: string;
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
  disableUser: (id: string) => post("/api/users/disable", { id }),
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
  zohoStatus: () => get<ZohoStatusView>("/api/zoho/status"),
  /** Zoho yetkilendirme adresini alır; tarayıcı oraya yönlendirilir. */
  async zohoConnect(): Promise<string | null> {
    const res = await post("/api/zoho/connect");
    const url = (res as { url?: unknown }).url;
    return res.ok && typeof url === "string" ? url : null;
  },
  zohoDisconnect: () => post("/api/zoho/disconnect"),
  info: (chat: string) => get<{ phone: string | null }>(`/api/chats/${chat}/info`),
  history: (chat: string) => get<OwnerPeriodView[]>(`/api/chats/${chat}/history`),
};
