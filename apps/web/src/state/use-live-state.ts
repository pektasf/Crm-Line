import { useCallback, useEffect, useRef, useState } from "react";

import { pollDelay, reloadOnVisibility } from "../domain/live";
import { api, type StateView } from "../services/api";

/**
 * Yöneticinin panel verisi. Sunucu değişikliği anında bildirir; seyrek sorgu hat durumu
 * ve kopan bağlantı içindir. Gizli sekmede sorgu seyrekleşir, sekme görünür olunca hemen
 * tazelenir (domain/live.ts).
 */
export function useLiveState(chatId: string | null) {
  const [state, setState] = useState<StateView | null>(null);
  const [offline, setOffline] = useState(false);
  /** Son başarılı yüklemenin zamanı (ms); "x sn önce" etiketi için. */
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const request = ++latest.current;
    try {
      // Arka plandaki sekme sohbeti okunmuş saymaz. Okundu önce işaretlenir ki dönen durumda
      // sayaç sıfırlanmış görünsün; hata yüklemeyi engellemez (B13: GET durum değiştirmez).
      if (chatId && !document.hidden) await api.markRead(chatId).catch(() => undefined);
      const next = await api.state(chatId);
      // Eski bir yanıt, seçili sohbetin mesajlarının üzerine yazmasın.
      if (request !== latest.current) return;
      setState(next);
      setOffline(false);
      setUpdatedAt(Date.now());
    } catch {
      setOffline(true);
    }
  }, [chatId]);

  useEffect(() => {
    // Başka sohbetin mesajları bir an bile görünmesin.
    setState((s) => s && { ...s, messages: [] });
    void reload();
    const events = new EventSource("/api/events");
    events.onmessage = () => void reload();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void reload();
        schedule();
      }, pollDelay(document.hidden));
    };
    let wasHidden = document.hidden;
    const onVisibility = () => {
      if (reloadOnVisibility(wasHidden, document.hidden)) void reload();
      wasHidden = document.hidden;
      schedule();
    };
    schedule();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      events.close();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [reload]);

  return { state, offline, updatedAt, reload };
}
