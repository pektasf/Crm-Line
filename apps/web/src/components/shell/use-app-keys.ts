import { useEffect, useRef } from "react";

import { COMPOSER_EVENT } from "../../domain/composer-mode";
import { appKeyAction, isPaletteKey } from "../../domain/shortcuts";
import { keyTarget, shortcutsOn } from "../../lib/key-target";
import { navigate } from "../../lib/use-route";
import { viewHash } from "../../lib/route";

/** Yazma kutusuna mod isteği (kısayol ve palet); kutu açık değilse sessizce yutulur. */
export const requestComposer = (mode: "note" | "reply" | "canned") =>
  window.dispatchEvent(new CustomEvent(COMPOSER_EVENT, { detail: mode }));

/**
 * Uygulama geneli tuşlar: ⌘/Ctrl+K palet (her yerde), `?` yardım, `/`, N, R, G+harf.
 * Karar `domain/shortcuts.ts` içindedir; burada yalnız olay bağlanır. Bir üst katman açık
 * iletişim kutusu varken (palet, yardım, medya) tek tuşlar zaten çalışmaz (inDialog).
 */
export function useAppKeys({
  role,
  onPalette,
  onHelp,
}: {
  role: "admin" | "agent";
  onPalette: () => void;
  onHelp: () => void;
}) {
  const pendingG = useRef<number | null>(null);
  const latest = useRef({ role, onPalette, onHelp });
  latest.current = { role, onPalette, onHelp };

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const { role, onPalette, onHelp } = latest.current;
      if (isPaletteKey(e)) {
        e.preventDefault();
        onPalette();
        return;
      }
      const res = appKeyAction(
        {
          key: e.key,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          altKey: e.altKey,
          shiftKey: e.shiftKey,
          isComposing: e.isComposing,
          target: keyTarget(e.target),
        },
        { enabled: shortcutsOn(), role, pendingG: pendingG.current, now: Date.now() },
      );
      pendingG.current = res.pendingG;
      if (res.consumed) e.preventDefault();
      const a = res.action;
      if (!a) return;
      if (a.type === "help") onHelp();
      else if (a.type === "goto") navigate(viewHash(a.view));
      else requestComposer(a.mode);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
}
