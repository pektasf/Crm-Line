import { useCallback, useEffect, useState } from "react";

import {
  lastErrorLabel,
  parseZohoReturn,
  trialCheckText,
  zohoWriteGate,
  type ZohoReturn,
} from "../../domain/zoho";
import { api, type ZohoStatusView } from "../../services/api";
import { Badge } from "../ui/Badge";
import { FormStatus } from "../ui/FormStatus";
import { Icon } from "../ui/Icon";
import { Skeleton } from "../ui/Skeleton";

const when = (iso: string) =>
  new Date(iso).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" });

/**
 * Yönetici: tek tıkla Zoho'ya bağlan / bağlantıyı kes (ADR-014). Belirteç arayüze hiç gelmez.
 *
 * Dilim 9: iki ayrı durum iki ayrı satırda gösterilir ve birbirine karışmaz:
 *  - "Bağlantı (OAuth)": `api.zohoStatus()` (izin alındı mı).
 *  - "Zoho'ya yazma": sunucunun genel notu (`state.zohoNote`, deneme hesabı doğrulaması) ve
 *    kapatma anahtarı. Bağlı olmak yazmanın açık olduğu anlamına gelmez.
 * Davranış değişmedi; yalnız görünüm.
 */
export function ZohoCard({
  offline = false,
  gateNote,
  killed = false,
}: {
  offline?: boolean;
  /** `state.zohoNote` (yalnız yönetici); verilmezse yazma satırı çizilmez. */
  gateNote?: string | null;
  killed?: boolean;
}) {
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

  const [trial, setTrial] = useState<{ note: string | null; error: string | null } | null>(null);
  const trialCheck = async () => {
    setNote("");
    setTrial(null);
    setBusy(true);
    const res = await api.zohoTrialCheck().catch(() => ({ ok: false as const }));
    setBusy(false);
    setTrial(trialCheckText(res));
  };

  const error = status && lastErrorLabel(status.lastError);
  const gate = gateNote !== undefined ? zohoWriteGate(gateNote, killed) : null;
  const blocked = offline ? "Bağlantı yok" : undefined;

  return (
    <section className="card tablecard zohocard" aria-labelledby="zoho-title">
      <header className="cardhead">
        <div className="cardhead__title">
          <span className="cardhead__icon" aria-hidden="true">
            <Icon name="link" />
          </span>
          <div>
            <h2 id="zoho-title">Zoho bağlantısı</h2>
            <p>CRM hesabına erişim izni ve Zoho'ya yazma durumu</p>
          </div>
        </div>
      </header>

      <div className="cardbody">
        {!status ? (
          <div className="zohocard__loading" aria-busy="true">
            <span className="sr-only" role="status">
              Yükleniyor
            </span>
            <Skeleton width="lg" />
            <Skeleton width="md" />
          </div>
        ) : (
          <dl className="statuslist">
            <div>
              <dt>
                Bağlantı (OAuth)
                <small>Panelin Zoho hesabına erişim izni</small>
              </dt>
              <dd>
                {!status.configured ? (
                  <>
                    <Badge tone="neutral" icon="pause">
                      Yapılandırılmadı
                    </Badge>
                    <span>Sunucuda ZOHO_CLIENT_ID ve ZOHO_CLIENT_SECRET tanımlı değil.</span>
                  </>
                ) : (
                  <>
                    {status.connected ? (
                      <Badge tone="ok" icon="check">
                        Bağlı
                      </Badge>
                    ) : (
                      <Badge tone="warn" icon="alert">
                        Bağlı değil
                      </Badge>
                    )}
                    <span>
                      Veri merkezi: {status.dataCenter}
                      {status.connected && status.source === "db" && status.connectedAt && (
                        <>
                          {" "}
                          · {when(status.connectedAt)}
                          {status.connectedBy ? ` · ${status.connectedBy}` : ""}
                        </>
                      )}
                    </span>
                    {status.connected && status.source === "env" && (
                      <span>
                        Bağlantı sunucu ayarından (.env) geliyor; panelden kesilemez. Aşağıdan
                        bağlanırsanız panel bağlantısı öncelikli olur.
                      </span>
                    )}
                    {error && (
                      <span className="zohocard__error" role="alert">
                        {error}
                      </span>
                    )}
                  </>
                )}
              </dd>
            </div>
            {gate && status.configured && (
              <div>
                <dt>
                  Zoho'ya yazma
                  <small>Deneme hesabı doğrulaması ve kapatma anahtarı</small>
                </dt>
                <dd>
                  <Badge tone={gate.tone} icon={gate.icon}>
                    {gate.label}
                  </Badge>
                  <span>{gate.detail}</span>
                  {gate.retry && status.connected && (
                    <button
                      type="button"
                      className="btn btn--sm"
                      disabled={busy || offline}
                      title={blocked}
                      onClick={() => void trialCheck()}
                    >
                      <Icon name="refresh" /> Şimdi yeniden dene
                    </button>
                  )}
                </dd>
              </div>
            )}
          </dl>
        )}
        {/* Bağlanma sonucu ve işlem hatası: ayrılmış satır, kart içeriği kaymaz. */}
        <FormStatus
          note={trial?.note ?? (outcome?.kind === "ok" ? "Zoho'ya bağlandı." : null)}
          tone="ok"
          error={
            (outcome?.kind === "error" ? outcome.message : null) || note || trial?.error || null
          }
        />
      </div>

      {status?.configured && (
        <div className="cardsection formactions formactions--start">
          <button
            type="button"
            className={status.connected ? "btn" : "btn btn--primary"}
            disabled={busy || offline}
            title={blocked}
            onClick={() => void connect()}
          >
            <Icon name={status.connected ? "refresh" : "link"} />
            {status.connected ? "Yeniden bağlan" : "Zoho'ya bağlan"}
          </button>
          {status.connected && status.source === "db" && (
            <button
              type="button"
              className="btn btn--danger"
              disabled={busy || offline}
              title={blocked}
              onClick={() => void disconnect()}
            >
              Bağlantıyı kes
            </button>
          )}
        </div>
      )}
    </section>
  );
}
