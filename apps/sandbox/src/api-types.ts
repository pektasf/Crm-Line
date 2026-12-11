/** Sunucu ile arayüz arasındaki JSON sözleşmesi. Tarihler ISO metnidir. */
export interface LineView {
  id: string;
  name: string;
  userId: string | null;
  status: string;
}

/** GET /api/lines/archived (K45, yalnız yönetici): kaldırılmış ve sohbeti olan hatlar. */
export interface ArchivedLineView {
  id: string;
  name: string;
  archivedAt: string;
  chats: number;
}

/**
 * POST /api/lines/archive yanıtı (K45). chats: hattaki sohbet sayısı (0 ise hat arşiv
 * listesinde de görünmez); sessionClosed: WhatsApp oturumu kapatılabildi mi.
 */
export interface ArchiveLineView {
  chats: number;
  sessionClosed: boolean;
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
  /** Sohbetteki (arşivlenmemiş) etiketler; StateView.tags ile eşlenir. */
  tagIds: string[];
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

export type TagColor = "green" | "blue" | "amber" | "red" | "violet" | "gray";

export interface TagView {
  id: string;
  name: string;
  color: TagColor;
}

/** İç not: WhatsApp'a ve Zoho'ya gitmez. Metin düz metindir. */
export interface NoteView {
  id: string;
  author: string;
  /** İstekteki kullanıcının yazdığı not. */
  mine: boolean;
  visibility: "team" | "admin";
  text: string;
  createdAt: string;
}

/** Sohbetin notları ve istekteki kullanıcının yazma yetkisi. */
export interface NotesView {
  canWrite: boolean;
  notes: NoteView[];
}

export interface CannedView {
  id: string;
  /** true: ortak (yönetici), false: kişisel. */
  shared: boolean;
  title: string;
  body: string;
}

export interface StateView {
  /** Kullanıcının görebildiği hatlar. */
  lines: LineView[];
  sending: boolean;
  /** Kapatma anahtarı açık: gönderim ve Zoho yazımı durduruldu (K38). */
  killed: boolean;
  zohoNote: string | null;
  backfillNote: string | null;
  /**
   * K40 ilk aktarım (yalnız yönetici, salt okunur): yeni Lead'e ilk mesajların Not/ek yazımı.
   * pending: bitmemiş sohbet; failed: vazgeçilen öğe; skippedFields: Zoho'nun reddettiği alanlar.
   * Özellik kapalıysa null.
   */
  firstTransfer: { pending: number; failed: number; skippedFields: string[] } | null;
  chats: ChatView[];
  messages: MessageView[];
  /** Kuruluşun arşivlenmemiş etiketleri. */
  tags: TagView[];
}

/** Zoho bağlantı durumu (ADR-014). Belirteç hiçbir alanda yer almaz. */
export interface ZohoStatusView {
  /** false: ZOHO_CLIENT_ID/SECRET tanımsız; özellik kapalı. */
  configured: boolean;
  connected: boolean;
  /** db: panelden bağlandı; env: .env belirteci (panelden kesilemez). */
  source: "db" | "env" | null;
  /** Veri merkezi, ör. zoho.eu. */
  dataCenter: string | null;
  accountsHost: string | null;
  apiHost: string | null;
  connectedAt: string | null;
  connectedBy: string | null;
  lastError: string | null;
  lastErrorAt: string | null;
}

export type Role = "admin" | "agent";

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
}

/** GET /api/sending/limits (ADR-019, yalnız yönetici). Telefon, chat_id ve metin içermez. */
export interface SendingLineLimitView {
  /** Hat kimliği (LineView.id); sayaç anahtarı olan oturum adı değildir. */
  lineId: string;
  /** Kayan 24 saat ve yalnız panelden gönderilenler; takvim günü (sentToday) değildir. */
  sentLastHour: number;
  sentLast24h: number;
  remainingHour: number;
  remainingDay: number;
  nextSlotAt: string | null;
}

export interface SendingLimitsView {
  limits: { perHour: number; perDay: number; minGapMs: number; maxLength: number };
  /** Gönderim kapısı açık mı; kapatma anahtarı açıkken false. */
  enabled: boolean;
  lines: SendingLineLimitView[];
}

/** Rapor uçları (ADR-020). Yalnız sayım; kişi, numara, chat_id ve mesaj metni yoktur. */
export interface VolumeDayView {
  /** Europe/Istanbul takvim günü, YYYY-MM-DD. */
  date: string;
  received: number;
  sent: number;
}
export interface VolumeReportView {
  /** Boş günler dahil, eskiden yeniye. */
  days: VolumeDayView[];
  /** Örgütün en eski mesajının günü; bundan önceki günler "veri yok" gösterilir. Mesaj yoksa null. */
  since: string | null;
}
export interface FirstResponseReportView {
  windowDays: 7;
  buckets: { under15m: number; from15to60m: number; over60m: number };
  total: number;
  /** Yanıtlanan dönem yoksa null. */
  medianSec: number | null;
}
