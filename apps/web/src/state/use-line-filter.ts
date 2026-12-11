import { useCallback, useState } from "react";

/** Oturumluk hat süzgeci anahtarı (mevcut; yeni anahtar yok, açık sekmeler bozulmaz). */
export const LINE_FILTER_KEY = "izgi-hat";
/** Gelen kutusunun "Zoho sahibi" süzgeci (Inbox açılışta okur). */
export const OWNER_FILTER_KEY = "izgi-sahip";

function read(key: string): string {
  try {
    return sessionStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function write(key: string, value: string) {
  try {
    if (value) sessionStorage.setItem(key, value);
    else sessionStorage.removeItem(key);
  } catch {
    // Depolama kapalıysa seçim yalnız bu sayfa ömründe geçerlidir.
  }
}

/** Gelen kutusu açılmadan önce sahip süzgecini yazar (Inbox kurulurken okur). */
export const writeOwnerFilter = (owner: string) => write(OWNER_FILTER_KEY, owner);
export const readOwnerFilter = () => read(OWNER_FILTER_KEY);

/**
 * Hat süzgecinin tek kaynağı (ADR-022 karar 4): Panel'de bir kez çağrılır. Değer ham kimliktir;
 * geçerliliği `domain/line-filter.ts` `effectiveLine` belirler. Danışmanda hat süzgeci yoktur
 * (ADR-021): değer hep "" ve yazım yapılmaz. Tarayıcı deposuna yalnız hat kimliği yazılır.
 */
export function useLineFilter(isAdmin: boolean): [string, (id: string) => void] {
  const [lineId, setLineId] = useState(() => read(LINE_FILTER_KEY));
  const select = useCallback(
    (id: string) => {
      if (!isAdmin) return;
      write(LINE_FILTER_KEY, id);
      setLineId(id);
    },
    [isAdmin],
  );
  return [isAdmin ? lineId : "", select];
}
