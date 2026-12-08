/** Sunucu ile arayüz arasındaki JSON sözleşmesi. Tarihler ISO metnidir. */
export interface ChatView {
  id: string;
  ref: string;
  name: string | null;
  lastAt: string;
  count: number;
  unread: number;
  preview: string | null;
  lastDirection: "in" | "out";
  lead: string | null;
  owner: string | null;
  leadUrl: string | null;
  /** Zoho bekleme veya yazma hatası açıklaması. */
  zohoError: string | null;
}

export interface MessageView {
  id: string;
  media: "image" | "audio" | "video" | "file" | null;
  fileName: string | null;
  delivery: "failed" | "sent" | "delivered" | "read" | "played" | null;
  direction: "in" | "out";
  type: string;
  text: string | null;
  sentAt: string;
}

export interface OwnerPeriodView {
  /** null: sahip kaydı başlamadan önceki mesajlar. */
  owner: string | null;
  from: string | null;
  /** null: hâlâ sahibi. */
  to: string | null;
  inbound: number;
  outbound: number;
  lastOutboundAt: string | null;
}

export interface StateView {
  status: string;
  sending: boolean;
  zohoNote: string | null;
  backfillNote: string | null;
  chats: ChatView[];
  messages: MessageView[];
}

export type Role = "admin" | "agent";

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
}
