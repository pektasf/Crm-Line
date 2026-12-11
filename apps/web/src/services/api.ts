/** Sandbox sunucusunun uçları. Aynı kökten sunulur; oturum çerezdedir. */
import type { GapView, OpsView, UserActivityView } from "../../../sandbox/src/activity-types.js";
import type {
  ArchivedLineView,
  ArchiveLineView,
  CannedView,
  FirstResponseReportView,
  NotesView,
  OwnerPeriodView,
  SendingLimitsView,
  StateView,
  TagColor,
  TagView,
  User,
  VolumeReportView,
  ZohoStatusView,
} from "../../../sandbox/src/api-types.js";

export type * from "../../../sandbox/src/api-types.js";
export type * from "../../../sandbox/src/activity-types.js";

export interface Me {
  user: User | null;
  needsSetup: boolean;
}
export interface Outcome {
  url?: string;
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

/** PUT/PATCH/DELETE: gövde yoksa da 4xx açıklaması okunur. */
async function send(
  method: "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: object,
): Promise<Outcome & { ok: boolean }> {
  const res = await fetch(
    path,
    body
      ? {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { method },
  );
  const data = (await res.json().catch(() => ({}))) as Outcome;
  return { ...data, ok: res.ok };
}

export const api = {
  me: () => get<Me>("/api/me"),
  setup: (input: object) => post("/api/setup", input),
  login: (input: object) => post("/api/login", input),
  logout: () => post("/api/logout"),
  /** Salt okunur; okundu işareti ayrı POST'tadır (B13). */
  state: (chat: string | null) =>
    get<StateView>(chat ? `/api/state?${new URLSearchParams({ chat })}` : "/api/state"),
  /** Sohbeti okundu işaretler; yalnız sohbetin sahibinin sayacı sıfırlanır (sunucu kuralı). */
  markRead: (chat: string) => post(`/api/chats/${chat}/read`),
  users: () => get<User[]>("/api/users"),
  createUser: (input: object) => post("/api/users", input),
  activity: () => get<UserActivityView[]>("/api/users/activity"),
  /** Yalnız yönetici (ADR-020). Sayfa açılışında ve elle yenilemede çağrılır; yoklama yok. */
  reportVolume: (days: 7 | 30) =>
    get<VolumeReportView>(`/api/reports/volume?${new URLSearchParams({ days: String(days) })}`),
  reportFirstResponse: () => get<FirstResponseReportView>("/api/reports/first-response"),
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
  /**
   * Hattı kaldırır (K45): WhatsApp oturumu kapanır, hat listeden çıkar; sohbet ve mesajlar
   * silinmez. Ret kodu (main_line, not_found) `code` alanındadır.
   */
  async archiveLine(
    id: string,
  ): Promise<(ArchiveLineView & { ok: true }) | { ok: false; code?: string }> {
    const res = await fetch("/api/lines/archive", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<ArchiveLineView> & {
      code?: string;
    };
    if (!res.ok) return { ok: false, ...(data.code ? { code: data.code } : {}) };
    return { ok: true, chats: data.chats ?? 0, sessionClosed: data.sessionClosed === true };
  },
  /** Kaldırılmış ve sohbeti olan hatlar (yalnız yönetici). */
  archivedLines: () => get<ArchivedLineView[]>("/api/lines/archived"),
  /** Yalnız yönetici (danışmana 403); kayan 24 saat, yalnız panelden gönderilenler (ADR-019). */
  sendingLimits: () => get<SendingLimitsView>("/api/sending/limits"),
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
  /** Deneme hesabı kapısını hemen yeniden dener (yönetici, 30 sn'de bir; K45). */
  zohoTrialCheck: async () => {
    const res = await post("/api/zoho/trial-check");
    return res as typeof res & { code?: string; state?: string; reason?: string | null };
  },
  info: (chat: string) => get<{ phone: string | null }>(`/api/chats/${chat}/info`),
  notes: (chat: string) => get<NotesView>(`/api/chats/${chat}/notes`),
  addNote: (chat: string, text: string, visibility: "team" | "admin") =>
    post(`/api/chats/${chat}/notes`, { text, visibility }),
  tags: () => get<TagView[]>("/api/tags"),
  createTag: (name: string, color: TagColor) => post("/api/tags", { name, color }),
  archiveTag: (id: string) => send("PATCH", `/api/tags/${id}`, { archived: true }),
  addChatTag: (chat: string, tag: string) => send("PUT", `/api/chats/${chat}/tags/${tag}`),
  removeChatTag: (chat: string, tag: string) => send("DELETE", `/api/chats/${chat}/tags/${tag}`),
  canned: () => get<CannedView[]>("/api/canned"),
  createCanned: (input: { title: string; body: string; shared: boolean }) =>
    post("/api/canned", input),
  deleteCanned: (id: string) => send("DELETE", `/api/canned/${id}`),
  history: (chat: string) => get<OwnerPeriodView[]>(`/api/chats/${chat}/history`),
};
