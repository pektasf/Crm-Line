import { useCallback, useEffect, useState } from "react";

import { shortDuration } from "../../domain/activity";
import { ago } from "../../domain/activity";
import { api, type OpsView, type StateView } from "../../services/api";
import { Badge } from "../ui/Badge";
import { FormStatus } from "../ui/FormStatus";
import { Icon } from "../ui/Icon";
import "../users/users.css";

/** Kapatma anahtarı ve Zoho sahip eşitleme (K38, Faz B/D). */
export function OpsPanel({ state, offline = false }: { state: StateView; offline?: boolean }) {
  const [ops, setOps] = useState<OpsView | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(
    () => api.ops().then(setOps, () => setNote("İşletme durumu alınamadı.")),
    [],
  );
  useEffect(() => {
    void load();
  }, [load, state]);

  const killed = ops?.killed ?? state.killed;
  const sync = ops?.ownerSync ?? null;

  return (
    <section
      className={killed ? "card tablecard ops-card ops-card--killed" : "card tablecard ops-card"}
      aria-labelledby="ops-title"
    >
      <header className="cardhead">
        <div className="cardhead__title">
          <span className="cardhead__icon" aria-hidden="true">
            <Icon name="shield" />
          </span>
          <div>
            <h2 id="ops-title">İşletme</h2>
            <p>Gönderimi durdurma ve Zoho sahip eşitleme</p>
          </div>
        </div>
      </header>
      <div className="ops">
        <div className="ops__block">
          <div className="ops__title">
            <h3>Kapatma anahtarı</h3>
            {killed ? (
              <Badge tone="danger" icon="shield">
                Açık
              </Badge>
            ) : (
              <Badge tone="neutral" icon="shield">
                Kapalı
              </Badge>
            )}
          </div>
          <p className="ops__text">
            {killed
              ? `Açık${ops?.killedAt ? ` (${ago(ops.killedAt)})` : ""}: gönderim ve Zoho yazımı durduruldu. Kapatınca gönderim yine kapalı başlar.`
              : "Kapalı. Tek tıkla gönderimi ve Zoho yazımını durdurur."}
          </p>
          <button
            type="button"
            className={killed ? "btn" : "btn btn--danger"}
            disabled={busy || offline}
            title={offline ? "Bağlantı yok" : undefined}
            onClick={() => {
              if (!killed && !window.confirm("Gönderim ve Zoho yazımı durdurulsun mu?")) return;
              setBusy(true);
              void api
                .setKill(!killed)
                .then(setOps, () => setNote("Anahtar değiştirilemedi."))
                .finally(() => setBusy(false));
            }}
          >
            {killed ? "Kapatmayı kaldır" : "Gönderimi ve Zoho yazımını durdur"}
          </button>
        </div>

        {sync && (
          <div className="ops__block">
            <div className="ops__title">
              <h3>Zoho sahip eşitleme</h3>
            </div>
            <p className="ops__text">
              Her {sync.intervalSec} sn'de {sync.pageSize} sohbet okunur
              {sync.lastPassMs !== null
                ? `; son tam tur ${shortDuration(Math.round(sync.lastPassMs / 1000))} (${sync.lastPassPages} sayfa), en kötü gecikme yaklaşık ${shortDuration(sync.worstDelaySec)}.`
                : "; henüz tam tur ölçülmedi."}{" "}
              Zoho değişikliği bildirimle gelmez, yoklanır.
            </p>
            <button
              type="button"
              className="btn"
              disabled={busy || sync.running || offline}
              title={offline ? "Bağlantı yok" : undefined}
              onClick={() => {
                setBusy(true);
                void api
                  .syncOwners()
                  .then((res) => setNote(res.message ?? ""))
                  .then(load)
                  .finally(() => setBusy(false));
              }}
            >
              Şimdi eşitle
            </button>
          </div>
        )}
      </div>
      <FormStatus note={note} className="ops__note" />
    </section>
  );
}
