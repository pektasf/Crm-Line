/**
 * Klavye kısayolları ve liste gezintisi (tasarım dilimi 2). Saf fonksiyonlar; DOM'a dokunmaz.
 *
 * - Liste (listbox) içinde: ok tuşları, Home/End odağı taşır; Enter/Boşluk sohbeti açar.
 * - Genel: J sonraki, K önceki sohbeti açar. Metin alanı, açılır liste veya iletişim kutusu
 *   odaktayken ve kullanıcı tek tuş kısayollarını kapattıysa çalışmaz (WCAG 2.1.4).
 * - Sınır kuralı: dolanma YOK. Son satırda "sonraki" son satırda kalır, ilkinde "önceki" ilkinde.
 *   Seçili satır yoksa "sonraki" ilk, "önceki" son satıra gider.
 */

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
