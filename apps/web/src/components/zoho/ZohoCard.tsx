import { useCallback, useEffect, useState } from "react";

import { lastErrorLabel, parseZohoReturn, type ZohoReturn } from "../../domain/zoho";
import { api, type ZohoStatusView } from "../../services/api";

const when = (iso: string) =>
  new Date(iso).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" });

/** Yönetici: tek tıkla Zoho'ya bağlan / bağlantıyı kes (ADR-014). Belirteç arayüze hiç gelmez. */
export function ZohoCard({ offline = false }: { offline?: boolean }) {
  const [status, setStatus] = useState<ZohoStatusView | null>(null);
  const [outcome, setOutcome] = useState<ZohoReturn>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () => api.zohoStatus().then(setStatus, () => setNote("Zoho durumu okunamadı.")),
    [],
  );

  useEffect(() => {
    // Zoho'dan dönüş: sonuç gösterilir, adres çubuğundan sorgu temizlenir.
    const returned = parseZohoReturn(window.location.search);
    if (returned) {
      setOutcome(returned);
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.hash}`);
    }
    void load();
  }, [load]);

  const connect = async () => {
    setNote("");
    setBusy(true);
    const url = await api.zohoConnect().catch(() => null);
    if (!url) {
      setBusy(false);
      return setNote("Bağlantı başlatılamadı.");
    }
    window.location.assign(url);
  };

  const disconnect = async () => {
    if (!window.confirm("Zoho bağlantısı kesilsin mi? Zoho'ya yazma ve okuma durur.")) return;
    setNote("");
    setBusy(true);
    const res = await api.zohoDisconnect().catch(() => null);
    setBusy(false);
    if (!res?.ok) setNote("Bağlantı kesilemedi.");
    setOutcome(null);
    await load();
  };

  const error = status && lastErrorLabel(status.lastError);

  return (
    <section className="card zohocard settings__zoho" aria-label="Zoho bağlantısı">
      <header>
        <h2>Zoho bağlantısı</h2>
        {status?.configured && (
          <span className={status.connected ? "badge badge--ok" : "badge badge--warn"}>
            {status.connected ? "Bağlı" : "Bağlı değil"}
          </span>
        )}
      </header>

      {outcome?.kind === "ok" && (
        <p className="muted" role="status">
          Zoho'ya bağlandı.
        </p>
      )}
      {outcome?.kind === "error" && (
        <p className="alert" role="alert">
          {outcome.message}
        </p>
      )}
      {note && (
        <p className="alert" role="alert">
          {note}
        </p>
      )}

      {!status ? (
        <p className="muted">Yükleniyor…</p>
      ) : !status.configured ? (
        <p className="muted">
          Zoho kapalı: sunucuda ZOHO_CLIENT_ID ve ZOHO_CLIENT_SECRET tanımlı değil.
        </p>
      ) : (
        <>
          <p className="muted">
            Veri merkezi: {status.dataCenter}
            {status.connected && status.source === "db" && status.connectedAt && (
              <>
                {" "}
                · {when(status.connectedAt)}
                {status.connectedBy ? ` · ${status.connectedBy}` : ""}
              </>
            )}
          </p>
          {status.connected && status.source === "env" && (
            <p className="muted">
              Bağlantı sunucu ayarından (.env) geliyor; panelden kesilemez. Aşağıdan bağlanırsanız
              panel bağlantısı öncelikli olur.
            </p>
          )}
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}
          <div className="linecard__actions">
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy || offline}
              title={offline ? "Bağlantı yok" : undefined}
              onClick={() => void connect()}
            >
              {status.connected ? "Yeniden bağlan" : "Zoho'ya bağlan"}
            </button>
            {status.connected && status.source === "db" && (
              <button
                type="button"
                className="btn btn--danger"
                disabled={busy || offline}
                title={offline ? "Bağlantı yok" : undefined}
                onClick={() => void disconnect()}
              >
                Bağlantıyı kes
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
