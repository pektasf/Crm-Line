/** Sunucu ile arayüz arasındaki JSON sözleşmesi. Tarihler ISO metnidir. */
export interface LineView {
  id: string;
  name: string;
  userId: string | null;
  status: string;
}

export interface ChatView {
  id: string;
  lineId: string;
  ref: string;
  name: string | null;
  lastAt: string;
  count: number;
  unread: number;
  preview: string | null;
  lastDirection: "in" | "out";
  /** Son yanıttan sonraki ilk gelen mesaj; yanıt bekleyen yoksa null. */
  waitingSince: string | null;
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
  /** Kullanıcının görebildiği hatlar. */
  lines: LineView[];
  sending: boolean;
  /** Kapatma anahtarı açık: gönderim ve Zoho yazımı durduruldu (K38). */
  killed: boolean;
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
