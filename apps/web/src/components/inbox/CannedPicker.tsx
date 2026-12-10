import { useEffect, useState } from "react";

import { matchCanned } from "../../domain/tags";
import { api, type CannedView } from "../../services/api";

/**
 * Hazır yanıt seçici. Seçilen metin yalnızca yanıt kutusuna konur; gönderim her zaman elle
 * yapılır (toplu/otomatik gönderim yasak, K16).
 */
export function CannedPicker({
  query,
  isAdmin,
  onPick,
  onClose,
  highlighted,
}: {
  query: string;
  isAdmin: boolean;
  onPick: (body: string) => void;
  onClose: () => void;
  /** Slash modunda klavye ile seçilecek ilk eşleşme için dışarıya bildirir. */
  highlighted?: (first: CannedView | null) => void;
}) {
  const [list, setList] = useState<CannedView[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [shared, setShared] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    api
      .canned()
      .then(setList)
      .catch(() => setList([]));
  useEffect(() => {
    void load();
  }, []);

  const shown = matchCanned(list ?? [], query);
  useEffect(() => highlighted?.(shown[0] ?? null));

  const create = async () => {
    setError(null);
    const res = await api.createCanned({ title, body, shared }).catch(() => null);
    if (!res?.ok) return setError(res?.message ?? "Kaydedilemedi.");
    setTitle("");
    setBody("");
    setAdding(false);
    await load();
  };

  const remove = async (c: CannedView) => {
    if (!window.confirm(`"${c.title}" silinsin mi?`)) return;
    await api.deleteCanned(c.id).catch(() => null);
    await load();
  };

  return (
    <div className="canned" role="listbox" aria-label="Hazır yanıtlar">
      <div className="canned__head">
        <b>Hazır yanıtlar</b>
        <button type="button" className="link" onClick={onClose}>
          Kapat
        </button>
      </div>
      {list && shown.length === 0 && <p className="muted pad">Eşleşen hazır yanıt yok.</p>}
      <ul>
        {shown.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              role="option"
              aria-selected="false"
              onClick={() => onPick(c.body)}
            >
              <b>{c.title}</b>
              <small>{c.shared ? "Ortak" : "Kişisel"}</small>
              <span>{c.body}</span>
            </button>
            {(c.shared ? isAdmin : true) && (
              <button
                type="button"
                className="link link--danger"
                aria-label={`${c.title} yanıtını sil`}
                onClick={() => void remove(c)}
              >
                Sil
              </button>
            )}
          </li>
        ))}
      </ul>
      {adding ? (
        <div className="canned__form">
          <input
            value={title}
            maxLength={60}
            placeholder="Başlık (en çok 60)"
            aria-label="Hazır yanıt başlığı"
            onChange={(e) => setTitle(e.target.value)}
          />
          <textarea
            rows={3}
            value={body}
            maxLength={1000}
            placeholder="Metin (en çok 1000)"
            aria-label="Hazır yanıt metni"
            onChange={(e) => setBody(e.target.value)}
          />
          {isAdmin && (
            <label>
              <input
                type="checkbox"
                checked={shared}
                onChange={(e) => setShared(e.target.checked)}
              />{" "}
              Ortak (herkes görür)
            </label>
          )}
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}
          <button
            type="button"
            className="btn"
            disabled={!title.trim() || !body.trim()}
            onClick={() => void create()}
          >
            Kaydet
          </button>
        </div>
      ) : (
        <button type="button" className="link" onClick={() => setAdding(true)}>
          Yeni hazır yanıt
        </button>
      )}
    </div>
  );
}
