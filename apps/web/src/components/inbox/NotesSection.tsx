import { useCallback, useEffect, useState } from "react";

import { NOTE_BLOCKED } from "../../domain/composer-mode";
import { api, type NoteView } from "../../services/api";
import { NoteItem } from "./NoteItem";

/**
 * İç notlar (liste). WhatsApp'a ve Zoho'ya gitmez. Metin her zaman düz metin olarak çizilir
 * (React kaçışlar; HTML yorumlanmaz). Not, yazma kutusunun "İç Not" modunda yazılır (dilim 3);
 * çekmece yalnız listeler. Yeni not SSE ile anında görünür.
 */
export function NotesSection({ chatId }: { chatId: string }) {
  const [notes, setNotes] = useState<NoteView[] | null>(null);
  const [canWrite, setCanWrite] = useState(true);

  const load = useCallback(async () => {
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
    void load();
    // Başka bir kullanıcının notu da anında görünür.
    const events = new EventSource("/api/events");
    events.onmessage = () => void load();
    return () => events.close();
  }, [load]);

  return (
    <section className="card" aria-label="İç notlar">
      <h3>Notlar</h3>
      <p className="muted small">
        İç not: WhatsApp'a ve Zoho'ya gitmez. Notlar silinmez; sohbet sahibi değişince yeni sahip
        eski notları da görür.
      </p>
      {notes?.length === 0 && <p className="muted">Not yok.</p>}
      <ul className="notes">
        {notes?.map((n) => (
          <NoteItem key={n.id} note={n} />
        ))}
      </ul>
      <p className="muted small" role="note">
        {canWrite ? (
          <>
            Not eklemek için alttaki yazma kutusunda <b>İç Not</b> modunu kullanın (<kbd>N</kbd>).
          </>
        ) : (
          NOTE_BLOCKED
        )}
      </p>
    </section>
  );
}
