import { useCallback, useEffect, useState } from "react";

import { api, type NoteView } from "../services/api";

/**
 * Sohbetin iç notları ve yazma yetkisi (mevcut `api.notes`, yeni uç yok). Gelen kutusunda tek
 * abonelik: tuval (not kartları) ve çekmece (not listesi) aynı veriyi kullanır. Yeni not anlık
 * sinyalle görünür.
 */
export function useNotes(chatId: string | null) {
  const [notes, setNotes] = useState<NoteView[] | null>(null);
  const [canWrite, setCanWrite] = useState(true);

  const load = useCallback(async () => {
    if (!chatId) return;
    try {
      const view = await api.notes(chatId);
      setNotes(view.notes);
      setCanWrite(view.canWrite);
    } catch {
      setNotes([]);
    }
  }, [chatId]);

  useEffect(() => {
    setNotes(null);
    if (!chatId) return;
    void load();
    // Başka bir kullanıcının notu da anında görünür.
    const events = new EventSource("/api/events");
    events.onmessage = () => void load();
    return () => events.close();
  }, [chatId, load]);

  return { notes, canWrite };
}
