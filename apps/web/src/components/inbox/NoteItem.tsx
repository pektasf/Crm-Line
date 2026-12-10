import { dayAndClock } from "../../domain/format";
import type { NoteView } from "../../services/api";

/** Tek iç not. Metin düz metin olarak çizilir: React kaçışlar, HTML yorumlanmaz. */
export function NoteItem({
  note,
  canDelete,
  onDelete,
}: {
  note: NoteView;
  canDelete: boolean;
  onDelete: (id: string) => void;
}) {
  return (
    <li className={note.visibility === "admin" ? "note note--admin" : "note"}>
      <p className="note__text">{note.text}</p>
      <small className="note__meta">
        {note.author} · {dayAndClock(note.createdAt)}
        {note.visibility === "admin" && <span className="notebadge">Yalnız yönetici</span>}
        {canDelete && (
          <button type="button" className="link link--danger" onClick={() => onDelete(note.id)}>
            Sil
          </button>
        )}
      </small>
    </li>
  );
}
