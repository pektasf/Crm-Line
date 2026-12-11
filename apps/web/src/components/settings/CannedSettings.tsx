import { useCallback, useEffect, useState } from "react";

import { cannedScopeLabel, firstLine } from "../../domain/settings";
import { api, type CannedView } from "../../services/api";
import { Badge } from "../ui/Badge";
import { EmptyState } from "../ui/EmptyState";
import { Check, Field } from "../ui/Field";
import { Icon } from "../ui/Icon";
import { Skeleton } from "../ui/Skeleton";

/** Hazır yanıtlar: listele, ekle, sil. Düzenleme ucu yok; düzenle düğmesi çizilmez. */
export function CannedSettings({ offline }: { offline: boolean }) {
  const [list, setList] = useState<CannedView[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [shared, setShared] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const load = useCallback(() => {
    setFailed(false);
    return api.canned().then(setList, () => setFailed(true));
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const add = async () => {
    setError(null);
    setNote("");
    const res = await api.createCanned({ title: title.trim(), body, shared }).catch(() => null);
    if (!res?.ok) return setError(res?.message ?? "Hazır yanıt kaydedilemedi.");
    setTitle("");
    setBody("");
    setShared(false);
    setNote("Hazır yanıt eklendi.");
    await load();
  };

  const remove = async (c: CannedView) => {
    if (!window.confirm(`"${c.title}" silinsin mi?`)) return;
    setError(null);
    const res = await api.deleteCanned(c.id).catch(() => null);
    if (!res?.ok) setError(res?.message ?? "Hazır yanıt silinemedi.");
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
          title="Hazır yanıtlar alınamadı"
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
              <Skeleton width="md" />
              <Skeleton width="sm" />
            </div>
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          compact
          icon="note"
          title="Henüz hazır yanıt yok"
          description="Aşağıdan ekleyin; yanıt kutusunda / yazınca seçilir."
        />
      ) : (
        <ul className="settings__list">
          {list.map((c) => (
            <li key={c.id}>
              <div className="settings__item">
                <span className="settings__itemtitle">{c.title}</span>
                <span className="cell-clip cell-sub" title={firstLine(c.body)}>
                  {firstLine(c.body)}
                </span>
              </div>
              <Badge tone="neutral" icon={c.shared ? "users" : "lock"}>
                {cannedScopeLabel(c.shared)}
              </Badge>
              <button
                type="button"
                className="btn btn--sm btn--danger"
                aria-label={`${c.title} yanıtını sil`}
                disabled={offline}
                title={blocked}
                onClick={() => void remove(c)}
              >
                Sil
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
        aria-labelledby="canned-new-title"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <h3 className="cardsection__title" id="canned-new-title">
          Yeni hazır yanıt
        </h3>
        <div className="formgrid">
          <Field
            label="Başlık"
            full
            count={`${title.length} / 60`}
            hint="Listede ve / seçicide görünen kısa ad."
            error="Başlık gerekli."
          >
            <input
              value={title}
              maxLength={60}
              required
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>
          <Field
            label="Metin"
            full
            count={`${body.length} / 1000`}
            hint="Yanıt kutusunda / yazınca seçilir."
            error="Metin gerekli."
          >
            <textarea
              rows={3}
              value={body}
              maxLength={1000}
              required
              onChange={(e) => setBody(e.target.value)}
            />
          </Field>
        </div>
        <div className="formactions">
          <span className="formactions__start">
            <Check
              label="Ekibe açık"
              hint="Açıksa tüm danışmanlar görür; kapalıysa yalnız siz."
              checked={shared}
              onChange={(e) => setShared(e.target.checked)}
            />
          </span>
          <button
            className="btn btn--primary"
            disabled={offline || !title.trim() || !body.trim()}
            title={blocked}
          >
            <Icon name="plus" /> Ekle
          </button>
        </div>
      </form>
      <p role="status" className={note ? "settings__note" : "sr-only"}>
        {note}
      </p>
    </>
  );
}
