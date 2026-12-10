import { useCallback, useEffect, useState } from "react";

import { shortDuration } from "../../domain/activity";
import { ago } from "../../domain/activity";
import { api, type OpsView, type StateView } from "../../services/api";
import "../users/users.css";

/** Kapatma anahtarı ve Zoho sahip eşitleme (K38, Faz B/D). */
export function OpsPanel({ state }: { state: StateView }) {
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
    <section className="card tablecard">
      <h2>İşletme</h2>
      <div className="ops">
        <div className="ops__block">
          <b>Kapatma anahtarı</b>
          <p className="muted">
            {killed
              ? `Açık${ops?.killedAt ? ` (${ago(ops.killedAt)})` : ""}: gönderim ve Zoho yazımı durduruldu. Kapatınca gönderim yine kapalı başlar.`
              : "Kapalı. Tek tıkla gönderimi ve Zoho yazımını durdurur."}
          </p>
          <button
            type="button"
            className={killed ? "btn" : "btn btn--danger"}
            disabled={busy}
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
            <b>Zoho sahip eşitleme</b>
            <p className="muted">
              Her {sync.intervalSec} sn'de {sync.pageSize} sohbet okunur
              {sync.lastPassMs !== null
                ? `; son tam tur ${shortDuration(Math.round(sync.lastPassMs / 1000))} (${sync.lastPassPages} sayfa), en kötü gecikme yaklaşık ${shortDuration(sync.worstDelaySec)}.`
                : "; henüz tam tur ölçülmedi."}{" "}
              Zoho değişikliği bildirimle gelmez, yoklanır.
            </p>
            <button
              type="button"
              className="btn"
              disabled={busy || sync.running}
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
      <p role="status" className="pad">
        {note}
      </p>
    </section>
  );
}
