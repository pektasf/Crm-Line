import { useCallback, useEffect, useState } from "react";

import { ago } from "../../domain/activity";
import { api, type OpsView } from "../../services/api";
import { Icon } from "../ui/Icon";

/**
 * Gelen kutusunda (yalnız yönetici) Zoho sahip eşitleme şeridi: son eşitleme zamanı ve "Şimdi
 * eşitle". Aynı uç Takip > İşletme kartındakidir (POST /api/owner-sync). Canlı bölge her zaman
 * DOM'dadır ve satır yüksekliği sabittir: mesaj gelince liste kaymaz.
 */
export function OwnerSyncBar({ offline, now }: { offline: boolean; now: number }) {
  const [ops, setOps] = useState<OpsView | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const load = useCallback(() => api.ops().then(setOps, () => undefined), []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 20_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const sync = ops?.ownerSync ?? null;
  // Zoho bağlı değilse ya da kapalıysa şerit yer tutmaz.
  if (!sync) return null;
  const running = busy || sync.running;
  const text = running
    ? "Eşitleniyor…"
    : result ||
      (sync.lastRunAt
        ? `Zoho sahipleri · son eşitleme ${ago(sync.lastRunAt, now)}`
        : "Zoho sahipleri · henüz eşitlenmedi");

  return (
    <div className="syncbar">
      <p role="status" className="syncbar__text" title={text}>
        {text}
      </p>
      <button
        type="button"
        className="btn syncbar__btn"
        disabled={running || offline}
        title={
          offline
            ? "Bağlantı yok"
            : `Zoho'daki sahip değişikliklerini hemen oku (otomatik: her ${sync.intervalSec} sn)`
        }
        onClick={() => {
          setBusy(true);
          setResult("");
          void api
            .syncOwners()
            .then(
              (res) => setResult(res.message ?? "Eşitleme istendi."),
              () => setResult("Eşitleme başlatılamadı."),
            )
            .then(load)
            .finally(() => setBusy(false));
        }}
      >
        <Icon name="refresh" />
        <span>Şimdi eşitle</span>
      </button>
    </div>
  );
}
