import {
  isMacPlatform,
  readShortcutsOn,
  shortcutsPrefValue,
  SHORTCUTS_PREF_KEY,
  type KeyTarget,
} from "../domain/shortcuts";

/** Tek tuş kısayolları açık mı? Depolama kapalıysa açık sayılır. */
export function shortcutsOn(): boolean {
  try {
    return readShortcutsOn(localStorage.getItem(SHORTCUTS_PREF_KEY));
  } catch {
    return true;
  }
}

export function setShortcutsOn(on: boolean): void {
  try {
    localStorage.setItem(SHORTCUTS_PREF_KEY, shortcutsPrefValue(on));
  } catch {
    // Depolama kapalıysa tercih yalnız bu oturumda geçerlidir.
  }
}

/** Olay hedefinin DOM'dan bağımsız özeti (domain/shortcuts işler). */
export function keyTarget(target: EventTarget | null): KeyTarget {
  if (!(target instanceof Element)) return { tagName: "" };
  return {
    tagName: target.tagName,
    type: target.getAttribute("type"),
    isContentEditable: target instanceof HTMLElement && target.isContentEditable,
    role: target.getAttribute("role"),
    inDialog: !!target.closest('[aria-modal="true"], dialog[open]'),
  };
}

export const isMac = () =>
  isMacPlatform(
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
      navigator.platform,
  );
