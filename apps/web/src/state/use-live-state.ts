import { useCallback, useEffect, useRef, useState } from "react";

import { api, type StateView } from "../services/api";

/**
 * Yöneticinin panel verisi. Sunucu değişikliği anında bildirir; seyrek sorgu hat durumu
 * ve kopan bağlantı içindir.
 */
export function useLiveState(chatId: string | null) {
  const [state, setState] = useState<StateView | null>(null);
  const [offline, setOffline] = useState(false);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const request = ++latest.current;
    try {
      // Arka plandaki sekme sohbeti okunmuş saymaz.
      const next = await api.state(chatId, !document.hidden);
      // Eski bir yanıt, seçili sohbetin mesajlarının üzerine yazmasın.
      if (request !== latest.current) return;
      setState(next);
      setOffline(false);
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
    const timer = setInterval(() => void reload(), 15_000);
    return () => {
      events.close();
      clearInterval(timer);
    };
  }, [reload]);

  return { state, offline, reload };
}
