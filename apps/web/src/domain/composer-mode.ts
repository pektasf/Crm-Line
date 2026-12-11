/**
 * Yazma kutusunun kalıcı mod çubuğu (tasarım dilimi 3). Saf fonksiyonlar; DOM'a dokunmaz.
 *
 * - İki mod: İç not (varsayılan; yöneticide "Temsilciye fısıltı") ve "Müşteriye yaz" (WhatsApp
 *   yanıtı). Sohbet değişince Not'a dönülür (bileşen sohbet başına yeniden kurulur; başlangıç
 *   modu DEFAULT_MODE). Yönetici de danışman da her sohbette Not ile başlar (S5).
 * - Her modun kendi taslağı vardır; taslaklar sohbet başına yalnız bellekte tutulur (sayfa
 *   yenilenince silinir; tarayıcı deposuna hasta metni yazılmaz).
 * - Hazır yanıt, ses ve dosya yalnız Yanıt modundadır. Not ne WhatsApp'a ne Zoho'ya gider.
 */

export type ComposerMode = "note" | "reply";
export type NoteVisibility = "team" | "admin";

export const DEFAULT_MODE: ComposerMode = "note";
export const MODES: readonly ComposerMode[] = ["note", "reply"];
/** Sunucudaki sınırlarla aynı (notes-store NOTE_MAX, sender LIMITS.maxLength). */
export const NOTE_MAX = 2000;
export const REPLY_MAX = 2000;

export interface ModeCopy {
  /** Mod çubuğundaki (sekme) ad. */
  label: string;
  /** Kimin göreceği: yazma kutusunun altında kalıcı yazı. */
  audience: string;
  /** Birincil düğme. */
  action: string;
  placeholder: string;
  /** Görsel ton: not amber (dikkat), yanıt nötr birincil (vurgu). */
  tone: "caution" | "accent";
  icon: "lock" | "whatsapp";
}

/** Rol: yalnız sekme adını etkiler (ürün sahibi kararı S4, tasarım v3 dilim 4). */
export type ComposerRole = "admin" | "agent";

/**
 * Sekme metinleri. Rol verilmezse danışman adı ("İç not") kullanılır; yönetici için not sekmesi
 * "Temsilciye fısıltı (iç not)" adını alır (yönetici danışmana koçluk notu bırakır). Yanıt sekmesi
 * herkes için "Müşteriye yaz"dır.
 */
export function modeCopy(
  mode: ComposerMode,
  visibility: NoteVisibility = "team",
  role: ComposerRole = "agent",
): ModeCopy {
  if (mode === "reply") {
    return {
      label: "Müşteriye yaz",
      audience: "Müşteriye gider",
      action: "WhatsApp'ta gönder",
      placeholder: "Müşteriye yazın (Enter: gönder, Shift+Enter: satır, /: hazır yanıt)",
      tone: "accent",
      icon: "whatsapp",
    };
  }
  return {
    label: role === "admin" ? "Temsilciye fısıltı (iç not)" : "İç not",
    audience: visibility === "admin" ? "Yalnız yönetici görür" : "Yalnız ekip görür",
    action: "Not bırak",
    placeholder: "İç not yazın (Ctrl+Enter: not bırak). Müşteriye ve Zoho'ya gitmez.",
    tone: "caution",
    icon: "lock",
  };
}

/** Mod değişince aria-live ile okunan cümle. */
export function modeAnnouncement(mode: ComposerMode, visibility: NoteVisibility = "team"): string {
  return mode === "reply"
    ? "Müşteriye yaz modu: yazdığınız WhatsApp'tan müşteriye gider."
    : `İç not modu: ${visibility === "admin" ? "yalnız yönetici görür" : "yalnız ekip görür"}, müşteriye gitmez.`;
}

/** Hazır yanıt, ses ve dosya yalnız Yanıt modunda. */
export const replyToolsShown = (mode: ComposerMode) => mode === "reply";

/** Not yazma yetkisi yoksa gösterilecek açıklama (sunucu kuralı: notes-routes.ts). */
export const NOTE_BLOCKED =
  "Notu yalnız sohbetin şimdiki sahibi veya yönetici yazar (sahip yoksa hattın danışmanı).";

export type ReplyGate = "monitor" | "closed_admin" | "closed_agent" | "open";

/**
 * Yanıt kapısı (ADR-021). Yönetici "Müdahale et" demeden izleme modundadır (K37). Danışman kendi
 * sohbetinde doğrudan yazar: müdahale adımı yoktur; gönderim kapalıysa yönetici açana kadar bekler
 * (genel gönderim anahtarı yöneticidedir, danışman yalnız durumunu görür).
 */
export function replyGate(i: { isAdmin: boolean; engaged: boolean; sending: boolean }): ReplyGate {
  if (i.isAdmin && !i.engaged) return "monitor";
  if (!i.sending) return i.isAdmin ? "closed_admin" : "closed_agent";
  return "open";
}

export const AGENT_SEND_OFF = "Gönderim kapalı. Yönetici açtığında yanıt yazabilirsiniz.";

export interface SubmitInput {
  mode: ComposerMode;
  text: string;
  busy: boolean;
  offline: boolean;
  /** Not: sunucunun bildirdiği yazma yetkisi. */
  canWriteNote: boolean;
  /** Yanıt: "Müdahale et" yapıldı mı? */
  engaged: boolean;
  /** Yanıt: sunucudaki gönderim kapısı açık mı? */
  sending: boolean;
}

/** Birincil düğme ve kısayol (Enter / Ctrl+Enter) aynı kuralı kullanır. */
export function canSubmit(input: SubmitInput): boolean {
  const text = input.text.trim();
  if (!text || input.busy || input.offline) return false;
  if (input.mode === "note") return input.canWriteNote && text.length <= NOTE_MAX;
  return input.engaged && input.sending && text.length <= REPLY_MAX;
}

export interface SubmitKey {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  isComposing?: boolean;
  repeat?: boolean;
}

/**
 * Metin kutusunda tuş gönderim/kayıt mı?
 * Yanıt: Enter gönderir, Shift+Enter satır. Not: notlar silinmediği için kazara kayıt olmasın
 * diye yalnız Ctrl/⌘+Enter kaydeder; düz Enter satırdır. Basılı tutulan tuş tekrar üretmez.
 */
export function isSubmitKey(mode: ComposerMode, e: SubmitKey): boolean {
  if (e.key !== "Enter" || e.isComposing || e.repeat || e.altKey) return false;
  if (mode === "note") return !!(e.ctrlKey || e.metaKey) && !e.shiftKey;
  return !e.shiftKey && !e.ctrlKey && !e.metaKey;
}

export type Drafts = Readonly<Record<ComposerMode, string>>;
export const EMPTY_DRAFTS: Drafts = { note: "", reply: "" };

/** Sohbet başına, mod başına bellekte taslak. Boş metin kaydı siler. */
export function createDraftStore() {
  const store = new Map<string, Drafts>();
  return {
    get: (chatId: string): Drafts => store.get(chatId) ?? EMPTY_DRAFTS,
    set(chatId: string, mode: ComposerMode, text: string): Drafts {
      const next = { ...(store.get(chatId) ?? EMPTY_DRAFTS), [mode]: text };
      if (!next.note && !next.reply) store.delete(chatId);
      else store.set(chatId, next);
      return next;
    },
    size: () => store.size,
  };
}
export type DraftStore = ReturnType<typeof createDraftStore>;

/** Yazma kutusu dışından (kısayol, komut paleti) gelen mod isteği: window olayı. */
export const COMPOSER_EVENT = "izgi:composer";
export type ComposerRequest = ComposerMode | "canned";
export const isComposerRequest = (v: unknown): v is ComposerRequest =>
  v === "note" || v === "reply" || v === "canned";
