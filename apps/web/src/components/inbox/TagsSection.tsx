import { useState } from "react";

import { TAG_COLORS, tagsOf } from "../../domain/tags";
import { api, type ChatView, type TagColor, type TagView } from "../../services/api";

export function TagChip({ tag }: { tag: TagView }) {
  return <span className={`tagchip tag--${tag.color}`}>{tag.name}</span>;
}

/** Sohbet etiketleri; yönetici etiket oluşturur ve arşivler (K38). */
export function TagsSection({
  chat,
  tags,
  isAdmin,
  reload,
}: {
  chat: ChatView;
  tags: TagView[];
  isAdmin: boolean;
  reload: () => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<TagColor>("green");
  const [error, setError] = useState<string | null>(null);
  const own = tagsOf(chat.tagIds, tags);
  const free = tags.filter((t) => !chat.tagIds.includes(t.id));

  const run = async (task: () => Promise<{ ok: boolean; message?: string }>, fail: string) => {
    setError(null);
    const res = await task().catch(() => null);
    if (!res?.ok) setError(res?.message ?? fail);
    await reload();
    return !!res?.ok;
  };

  return (
    <section className="details__section" aria-label="Etiketler">
      <h3 className="details__label">Etiketler</h3>
      {own.length === 0 && <p className="muted">Etiket yok.</p>}
      <ul className="tagrow">
        {own.map((t) => (
          <li key={t.id} className={`tagchip tag--${t.color}`}>
            {t.name}
            <button
              type="button"
              className="tagchip__x"
              aria-label={`${t.name} etiketini çıkar`}
              onClick={() =>
                void run(() => api.removeChatTag(chat.id, t.id), "Etiket çıkarılamadı.")
              }
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      {free.length > 0 && (
        <select
          value=""
          aria-label="Etiket ekle"
          onChange={(e) =>
            e.target.value &&
            void run(() => api.addChatTag(chat.id, e.target.value), "Etiket eklenemedi.")
          }
        >
          <option value="">Etiket ekle…</option>
          {free.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      )}
      <p className="alert" role="alert">
        {error}
      </p>
      {isAdmin && (
        <details className="tagadmin">
          <summary>Etiketleri yönet</summary>
          <ul className="tagrow">
            {tags.map((t) => (
              <li key={t.id} className={`tagchip tag--${t.color}`}>
                {t.name}
                <button
                  type="button"
                  className="tagchip__x"
                  aria-label={`${t.name} etiketini arşivle`}
                  onClick={() => {
                    if (window.confirm(`"${t.name}" arşivlensin mi? Sohbetlerden de kalkar.`)) {
                      void run(() => api.archiveTag(t.id), "Etiket arşivlenemedi.");
                    }
                  }}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          <div className="tagadmin__form">
            <input
              value={name}
              maxLength={32}
              aria-label="Yeni etiket adı"
              placeholder="Yeni etiket (en çok 32 karakter)"
              onChange={(e) => setName(e.target.value)}
            />
            <select
              value={color}
              aria-label="Etiket rengi"
              onChange={(e) => setColor(e.target.value as TagColor)}
            >
              {TAG_COLORS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn"
              disabled={!name.trim()}
              onClick={() =>
                void run(() => api.createTag(name.trim(), color), "Etiket oluşturulamadı.").then(
                  (ok) => ok && setName(""),
                )
              }
            >
              Oluştur
            </button>
          </div>
        </details>
      )}
    </section>
  );
}
