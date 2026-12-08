/**
 * Etki alanı tipleri. Hepsi sahte veriyle çalışır; gerçek hasta verisi içermez.
 * Şema kaynağı packages/database/migrations'tır, bu tipler yalnızca arayüz modelidir.
 */

export type DayKey = "today" | "yesterday";

export type MessageBody =
  | { type: "text"; text: string }
  | { type: "image"; alt: string }
  | { type: "audio"; seconds: number }
  | { type: "file"; name: string; size: string }
  | { type: "unavailable"; reason: string };

export type Message = {
  id: string;
  direction: "in" | "out";
  /** Görüntülenen saat, örn. "10:02". Sıralama veri katmanındadır. */
  at: string;
  day: DayKey;
  /** Grup sohbetlerinde gönderen adı. */
  author?: string;
  body: MessageBody;
};

export type ZohoRef = {
  type: "lead" | "contact";
  id: string;
  owner: string;
};

export type ChatKind = "direct" | "group";

export type Chat = {
  id: string;
  name: string;
  /** Maskelenmiş kanal kimliği; gerçek numara değildir. */
  address: string;
  kind: ChatKind;
  status: "open" | "closed";
  spam: boolean;
  favourite: boolean;
  unread: number;
  lastActivity: string;
  zoho: ZohoRef | null;
  tags: string[];
  messages: Message[];
};

export type ChatFilter =
  | "all"
  | "unread"
  | "assigned"
  | "groups"
  | "favourite"
  | "closed"
  | "spam";

export type LineStatus = "connected" | "disconnected" | "restricted" | "pending";

export type Line = {
  id: string;
  label: string;
  phoneMasked: string;
  status: LineStatus;
  messagesToday: number;
  lastMessageAt: string;
  hint: string;
  /** Son 24 saatin saatlik mesaj sayısı; hat sağlığı grafiği için. */
  hourly: number[];
};

export type DemoMode = "normal" | "offline" | "restricted" | "error" | "empty" | "gap";
