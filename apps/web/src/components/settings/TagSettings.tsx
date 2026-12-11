import { useCallback, useEffect, useState } from "react";

import { TAG_COLORS } from "../../domain/tags";
import { api, type TagColor, type TagView } from "../../services/api";
import { EmptyState } from "../ui/EmptyState";
import { Field } from "../ui/Field";
import { Icon } from "../ui/Icon";
import { Skeleton } from "../ui/Skeleton";

/** Etiketler: listele, ekle, arşivle. Yeniden adlandırma ucu yok. */
export function TagSettings({ offline }: { offline: boolean }) {
  const [list, setList] = useState<TagView[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState<TagColor>("green");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const load = useCallback(() => {
    setFailed(false);
    return api.tags().then(setList, () => setFailed(true));
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const add = async () => {
    setError(null);
    setNote("");
    const res = await api.createTag(name.trim(), color).catch(() => null);
    if (!res?.ok) return setError(res?.message ?? "Etiket oluşturulamadı.");
    setName("");
    setNote("Etiket eklendi.");
    await load();
  };

  const archive = async (t: TagView) => {
    if (!window.confirm(`"${t.name}" arşivlensin mi? Sohbetlerden de kalkar.`)) return;
    setError(null);
    const res = await api.archiveTag(t.id).catch(() => null);
    if (!res?.ok) setError(res?.message ?? "Etiket arşivlenemedi.");
    await load();
  };

  const blocked = offline ? "Bağlantı yok" : undefined;
  return (
    <>
      {failed ? (
        <EmptyState
          compact
          alert
          icon="alert"
          title="Etiketler alınamadı"
          description="Bağlantıyı denetleyip yeniden deneyin."
        >
          <button type="button" className="btn" onClick={() => void load()}>
            <Icon name="refresh" /> Yeniden dene
          </button>
        </EmptyState>
      ) : !list ? (
        <div className="settings__skel" aria-busy="true">
          <p className="sr-only" role="status">
            Yükleniyor
          </p>
          {[0, 1, 2].map((i) => (
            <div key={i} className="pageskel__row" aria-hidden="true">
              <Skeleton width="sm" />
            </div>
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          compact
          icon="filter"
          title="Henüz etiket yok"
          description="Aşağıdan ekleyin; sohbetlere etiket olarak eklenir."
        />
      ) : (
        <ul className="settings__list">
          {list.map((t) => (
            <li key={t.id}>
              <div className="settings__item">
                <span className={`tagchip tag--${t.color}`}>{t.name}</span>
              </div>
              <button
                type="button"
                className="btn btn--sm"
                aria-label={`${t.name} etiketini arşivle`}
                disabled={offline}
                title={blocked}
                onClick={() => void archive(t)}
              >
                Arşivle
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p className="inlinealert settings__alert" role="alert">
          <Icon name="alert" />
          {error}
        </p>
      )}
      <form
        className="cardsection"
        aria-labelledby="tag-new-title"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <h3 className="cardsection__title" id="tag-new-title">
          Yeni etiket
        </h3>
        <div className="formgrid formgrid--inline">
          <Field label="Etiket adı" count={`${name.length} / 32`}>
            <input value={name} maxLength={32} required onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Renk">
            <select value={color} onChange={(e) => setColor(e.target.value as TagColor)}>
              {TAG_COLORS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          <button className="btn btn--primary" disabled={offline || !name.trim()} title={blocked}>
            <Icon name="plus" /> Ekle
          </button>
        </div>
        <p className="field__hint">
          Önizleme: <span className={`tagchip tag--${color}`}>{name.trim() || "Etiket"}</span>
        </p>
      </form>
      <p role="status" className={note ? "settings__note" : "sr-only"}>
        {note}
      </p>
    </>
  );
}
