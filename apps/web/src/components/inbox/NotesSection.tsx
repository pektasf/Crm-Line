import { useCallback, useEffect, useState } from "react";

import { api, type NoteView } from "../../services/api";
import { NoteItem } from "./NoteItem";

const NOTE_MAX = 2000;

/**
 * İç notlar. WhatsApp'a ve Zoho'ya gitmez. Metin her zaman düz metin olarak çizilir
 * (React kaçışlar; HTML yorumlanmaz).
 */
export function NotesSection({ chatId, isAdmin }: { chatId: string; isAdmin: boolean }) {
  const [notes, setNotes] = useState<NoteView[] | null>(null);
  const [canWrite, setCanWrite] = useState(true);
  const [text, setText] = useState("");
  const [visibility, setVisibility] = useState<"team" | "admin">("team");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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

  const add = async () => {
    if (!canWrite || busy || !text.trim()) return;
    setBusy(true);
    setError(null);
    const res = await api.addNote(chatId, text, isAdmin ? visibility : "team").catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setError(res?.message ?? "Not eklenemedi.");
      return;
    }
    setText("");
    await load();
  };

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
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      {!canWrite && (
        <p className="muted" role="note">
          Notu yalnız sohbetin sahibi veya yönetici yazar.
        </p>
      )}
      <textarea
        disabled={!canWrite}
        rows={3}
        maxLength={NOTE_MAX}
        value={text}
        aria-label="Yeni iç not"
        placeholder="İç not yazın"
        onChange={(e) => setText(e.target.value)}
      />
      <div className="notes__form">
        {isAdmin && (
          <select
            disabled={!canWrite}
            value={visibility}
            aria-label="Not görünürlüğü"
            onChange={(e) => setVisibility(e.target.value === "admin" ? "admin" : "team")}
          >
            <option value="team">Ekip görür</option>
            <option value="admin">Yalnız yönetici</option>
          </select>
        )}
        <span className="muted small">
          {text.length}/{NOTE_MAX}
        </span>
        <button
          type="button"
          className="btn"
          disabled={!canWrite || busy || !text.trim()}
          onClick={() => void add()}
        >
          Not ekle
        </button>
      </div>
    </section>
  );
}
