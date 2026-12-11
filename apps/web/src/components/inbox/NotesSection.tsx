import { NOTE_BLOCKED } from "../../domain/composer-mode";
import type { NoteView } from "../../services/api";
import { NoteItem } from "./NoteItem";

/**
 * İç notlar (liste). WhatsApp'a ve Zoho'ya gitmez. Metin her zaman düz metin olarak çizilir
 * (React kaçışlar; HTML yorumlanmaz). Not, yazma kutusunun "İç not" sekmesinde yazılır (dilim 3);
 * çekmece yalnız listeler. Veri gelen kutusundaki tek abonelikten gelir (`useNotes`).
 */
export function NotesSection({ notes, canWrite }: { notes: NoteView[] | null; canWrite: boolean }) {
  return (
    <section className="card" aria-label="İç notlar">
      <header className="card__head">
        <h3>Notlar</h3>
        {notes && notes.length > 0 && <span className="card__meta">{notes.length}</span>}
      </header>
      <p className="muted small">
        İç not: WhatsApp'a ve Zoho'ya gitmez. Notlar silinmez; sohbet sahibi değişince yeni sahip
        eski notları da görür.
      </p>
      {notes === null && <span className="skel skel--w-lg" aria-hidden="true" />}
      {notes?.length === 0 && <p className="muted">Not yok.</p>}
      <ul className="notes">
        {notes?.map((n) => (
          <NoteItem key={n.id} note={n} />
        ))}
      </ul>
      <p className="muted small" role="note">
        {canWrite ? (
          <>
            Not eklemek için alttaki yazma kutusunda <b>İç not</b> sekmesini kullanın (<kbd>N</kbd>
            ).
          </>
        ) : (
          NOTE_BLOCKED
        )}
      </p>
    </section>
  );
}
