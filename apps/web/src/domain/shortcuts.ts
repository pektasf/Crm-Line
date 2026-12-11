/**
 * Klavye kısayolları ve liste gezintisi (tasarım dilimi 2). Saf fonksiyonlar; DOM'a dokunmaz.
 *
 * - Liste (listbox) içinde: ok tuşları, Home/End odağı taşır; Enter/Boşluk sohbeti açar.
 * - Genel: J sonraki, K önceki sohbeti açar. Metin alanı, açılır liste veya iletişim kutusu
 *   odaktayken ve kullanıcı tek tuş kısayollarını kapattıysa çalışmaz (WCAG 2.1.4).
 * - Sınır kuralı: dolanma YOK. Son satırda "sonraki" son satırda kalır, ilkinde "önceki" ilkinde.
 *   Seçili satır yoksa "sonraki" ilk, "önceki" son satıra gider.
 * - Uygulama (dilim 3): `?` yardım, `/` hazır yanıt, N not, R yanıt, G+harf sayfa; Ctrl/⌘+K palet.
 */
import { viewAllowed } from "./access";
import type { View } from "../lib/route";

export type ListAction = "next" | "prev" | "first" | "last" | "open";
export type GlobalAction = "next" | "prev";

/** Kısayolun düştüğü öğenin DOM'dan bağımsız özeti. */
export interface KeyTarget {
  tagName: string;
  /** input öğesinin türü (text, search, checkbox …). */
  type?: string | null;
  isContentEditable?: boolean;
  role?: string | null;
  /** Öğe açık bir iletişim kutusunun (aria-modal, dialog) içinde mi? */
  inDialog?: boolean;
}

export interface KeyInput {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  isComposing?: boolean;
  target: KeyTarget;
}

const LIST_KEYS: Record<string, ListAction> = {
  ArrowDown: "next",
  ArrowUp: "prev",
  Home: "first",
  End: "last",
  Enter: "open",
  " ": "open",
};

/** Listbox içindeki tuşun eylemi; tanınmayan tuş için null. */
export const listKeyAction = (key: string): ListAction | null => LIST_KEYS[key] ?? null;

/** Metin girilmeyen input türleri: bunlar odaktayken tek tuş kısayolu çalışabilir. */
const NON_TEXT_INPUTS = new Set([
  "button",
  "checkbox",
  "radio",
  "submit",
  "reset",
  "file",
  "range",
  "color",
  "image",
]);

const TEXT_ROLES = new Set(["textbox", "combobox", "searchbox", "spinbutton"]);

/** Öğe yazı girişi alıyor mu? (input, textarea, select, contenteditable, metin rolleri) */
export function isTextEntry(target: KeyTarget): boolean {
  const tag = target.tagName.toUpperCase();
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") return !NON_TEXT_INPUTS.has((target.type ?? "text").toLowerCase());
  if (target.isContentEditable) return true;
  return !!target.role && TEXT_ROLES.has(target.role);
}

/** Genel J/K kısayolu. enabled=false ise (kullanıcı kapattıysa) hiçbir tuş yakalanmaz. */
export function globalKeyAction(input: KeyInput, enabled: boolean): GlobalAction | null {
  if (!enabled) return null;
  if (input.ctrlKey || input.metaKey || input.altKey || input.shiftKey || input.isComposing) {
    return null;
  }
  if (input.target.inDialog || isTextEntry(input.target)) return null;
  const key = input.key.toLowerCase();
  return key === "j" ? "next" : key === "k" ? "prev" : null;
}

/**
 * Yeni dizin. current = -1: seçili yok. Liste boşsa -1.
 * Dolanma yok (bkz. dosya başı); "open" dizini değiştirmez.
 */
export function stepIndex(current: number, length: number, action: ListAction): number {
  if (length <= 0) return -1;
  const last = length - 1;
  const at = current >= 0 && current <= last ? current : -1;
  switch (action) {
    case "first":
      return 0;
    case "last":
      return last;
    case "next":
      return at < 0 ? 0 : Math.min(at + 1, last);
    case "prev":
      return at < 0 ? last : Math.max(at - 1, 0);
    case "open":
      return at;
  }
}

/** Tek tuş kısayolu tercihi (localStorage). Kayıt yoksa açık; yalnız "0" kapalıdır. */
export const SHORTCUTS_PREF_KEY = "izgi.shortcuts.on";
export const readShortcutsOn = (stored: string | null) => stored !== "0";
export const shortcutsPrefValue = (on: boolean) => (on ? "1" : "0");

// ---- Uygulama kısayolları (tasarım dilimi 3) -------------------------------------------------

/** G'den sonra ikinci harf için süre. */
export const G_TIMEOUT_MS = 1500;

/** G + harf → sayfa. Rol kuralı domain/access.ts: danışman yalnız Gelen kutusuna gider. */
export const GOTO_KEYS: readonly { key: string; view: View; label: string }[] = [
  { key: "i", view: "inbox", label: "Gelen kutusu" },
  { key: "t", view: "follow", label: "Takip" },
  { key: "h", view: "lines", label: "Hatlar" },
  { key: "k", view: "users", label: "Kullanıcılar" },
  { key: "r", view: "reports", label: "Raporlar" },
  { key: "a", view: "settings", label: "Ayarlar" },
  { key: "m", view: "myline", label: "Hattım" },
];

export { viewAllowed };

export type AppAction =
  | { type: "help" }
  | { type: "goto"; view: View }
  | { type: "composer"; mode: "note" | "reply" | "canned" };

export interface AppKeyState {
  /** Tek tuş kısayolları açık mı (izgi.shortcuts.on). */
  enabled: boolean;
  role: "admin" | "agent";
  /** Bekleyen G basışının zamanı; yoksa null. */
  pendingG: number | null;
  now: number;
}

export interface AppKeyResult {
  action: AppAction | null;
  /** Sonraki durum: G bekleniyor mu (zaman damgası). */
  pendingG: number | null;
  /** Tuş tüketildi mi? (preventDefault; J/K gibi diğer dinleyiciler çalışmaz) */
  consumed: boolean;
}

const NONE: AppKeyResult = { action: null, pendingG: null, consumed: false };

/**
 * Tek tuş uygulama kısayolları: `?` yardım, `/` hazır yanıt, N not, R yanıt, G+harf sayfa.
 * J/K burada değil (ChatList). Metin alanı ve iletişim kutusu odaktayken, Ctrl/⌘/Alt ile, IME
 * bileşiminde ve kullanıcı kapattıysa çalışmaz. `?` ve `/` Shift ile gelebilir (Türkçe Q
 * klavyede `/` Shift+7'dir); harfler Shift ile çalışmaz.
 */
export function appKeyAction(input: KeyInput, state: AppKeyState): AppKeyResult {
  if (!state.enabled) return NONE;
  if (input.ctrlKey || input.metaKey || input.altKey || input.isComposing) return NONE;
  if (input.target.inDialog || isTextEntry(input.target)) return NONE;
  const key = input.key;
  if (key === "?") return { action: { type: "help" }, pendingG: null, consumed: true };
  if (key === "/") {
    return { action: { type: "composer", mode: "canned" }, pendingG: null, consumed: true };
  }
  if (input.shiftKey || key.length !== 1) return NONE;
  const letter = key.toLocaleLowerCase("tr");
  const waiting = state.pendingG !== null && state.now - state.pendingG <= G_TIMEOUT_MS;
  if (waiting) {
    const go = GOTO_KEYS.find((g) => g.key === letter);
    if (go && viewAllowed(go.view, state.role)) {
      return { action: { type: "goto", view: go.view }, pendingG: null, consumed: true };
    }
    // Tanınmayan ikinci harf diziyi bitirir; tuş başkasına (ör. J) kalır.
    if (letter !== "g") return NONE;
  }
  if (letter === "g") return { action: null, pendingG: state.now, consumed: true };
  if (letter === "n") {
    return { action: { type: "composer", mode: "note" }, pendingG: null, consumed: true };
  }
  if (letter === "r") {
    return { action: { type: "composer", mode: "reply" }, pendingG: null, consumed: true };
  }
  return NONE;
}

/**
 * Komut paleti: Ctrl+K veya ⌘K. Değiştiricili olduğu için (WCAG 2.1.4 kapsamı dışı) tek tuş
 * tercihi kapalıyken ve metin alanında da çalışır.
 */
export function isPaletteKey(
  input: Pick<KeyInput, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">,
): boolean {
  if (input.altKey || input.shiftKey) return false;
  if (!input.ctrlKey === !input.metaKey) return false;
  return input.key.toLocaleLowerCase("tr") === "k";
}

/** Platform adı (navigator.userAgentData.platform veya navigator.platform) Apple mı? */
export const isMacPlatform = (platform: string | null | undefined) =>
  /mac|iphone|ipad|ipod/i.test(platform ?? "");

/** Değiştirici tuş etiketi: Apple'da ⌘, diğerlerinde Ctrl. */
export const modKeyLabel = (mac: boolean) => (mac ? "⌘" : "Ctrl");

export interface ShortcutEntry {
  keys: readonly string[];
  label: string;
  /** Tek tuş kısayolu mu (anahtarla kapatılır). */
  single: boolean;
}

export interface ShortcutGroup {
  title: string;
  items: readonly ShortcutEntry[];
}

/** Yardım panelindeki liste; tuşlar platforma göre etiketlenir. */
export function shortcutGroups(mac: boolean, role: "admin" | "agent" = "admin"): ShortcutGroup[] {
  const mod = modKeyLabel(mac);
  return [
    {
      title: "Genel",
      items: [
        { keys: [mod, "K"], label: "Komut paleti (her yerde)", single: false },
        { keys: ["?"], label: "Bu yardım", single: true },
        { keys: ["Esc"], label: "Açık pencereyi kapat", single: false },
      ],
    },
    {
      title: "Sohbet listesi",
      items: [
        { keys: ["J"], label: "Sonraki sohbet", single: true },
        { keys: ["K"], label: "Önceki sohbet", single: true },
        { keys: ["↑", "↓"], label: "Listede gez (liste odaktayken)", single: false },
        { keys: ["Enter"], label: "Odaktaki sohbeti aç", single: false },
      ],
    },
    {
      title: "Yazma kutusu",
      items: [
        { keys: ["N"], label: "İç not modu", single: true },
        { keys: ["R"], label: "WhatsApp yanıtı modu", single: true },
        { keys: ["/"], label: "Hazır yanıt (yanıt modunda)", single: true },
        { keys: [mod, "Enter"], label: "Notu kaydet", single: false },
        { keys: ["Enter"], label: "Yanıtı gönder (Shift+Enter: satır)", single: false },
      ],
    },
    {
      title: "Sayfalar",
      items: GOTO_KEYS.filter((g) => viewAllowed(g.view, role)).map((g) => ({
        keys: ["G", g.key.toUpperCase()],
        label: g.label,
        single: true,
      })),
    },
  ];
}
