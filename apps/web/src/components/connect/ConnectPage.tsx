import { useEffect, useReducer } from "react";

import { formatCountdown } from "../../domain/format";
import { initialQrState, qrReducer, type QrAction, type QrState } from "../../domain/qr";
import { navigate } from "../../lib/use-route";
import { Icon } from "../ui/Icon";
import { StatusPill } from "../ui/StatusPill";
import { QrArt } from "./QrArt";

const STEPS = [
  "Telefonda WhatsApp'ı açın",
  "Ayarlar → Bağlı cihazlar → Cihaz bağla",
  "Ekrandaki QR kodu okutun",
] as const;

export function ConnectPage() {
  const [qr, dispatch] = useReducer(
    (state: QrState, action: QrAction) => qrReducer(state, action),
    undefined,
    () => initialQrState(),
  );

  useEffect(() => {
    if (qr.phase !== "active") return;
    const timer = window.setInterval(() => dispatch({ type: "tick" }), 1000);
    return () => window.clearInterval(timer);
  }, [qr.phase]);

  return (
    <div className="page page--narrow">
      <button type="button" className="backlink" onClick={() => navigate("#/lines")}>
        <Icon name="back" />
        Hatlar
      </button>

      <div className="connect">
        <div className="connect__intro">
          <h1 className="pagehead__title">Test hattını bağla</h1>
          <p className="pagehead__sub">
            QR kod yalnızca bu oturum için üretilir ve süresi dolunca yenilenir.
          </p>

          <ol className="steps">
            {STEPS.map((step, index) => (
              <li key={step} className="steps__item">
                <span className="steps__no">{index + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>

          <div className="connect__notes">
            <p>
              <Icon name="shield" />
              QR ekran görüntüsü almayın, paylaşmayın.
            </p>
            <p>
              <Icon name="clock" />
              Bağlantı koptuğunda yeniden bağlanma otomatik yapılmaz.
            </p>
          </div>
        </div>

        <div className="connect__panel">
          {qr.phase === "connected" ? (
            <div className="connect__success">
              <span className="connect__check">
                <Icon name="check" />
              </span>
              <h2>Hat bağlandı</h2>
              <p className="muted">
                Test Hattı artık mesaj alıyor. Sohbetler gelen kutusunda listelenir.
              </p>
              <div className="connect__success-actions">
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => navigate("#/inbox")}
                >
                  Sohbetlere git
                </button>
                <button type="button" className="btn" onClick={() => dispatch({ type: "refresh" })}>
                  Yeni QR oluştur
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="connect__qrhead">
                <StatusPill tone={qr.phase === "expired" ? "warn" : "ok"}>
                  {qr.phase === "expired" ? "Süre doldu" : "QR bekleniyor"}
                </StatusPill>
                <span className="muted small">Test Hattı</span>
              </div>

              <div className={qr.phase === "expired" ? "qrbox is-expired" : "qrbox"}>
                <QrArt dimmed={qr.phase === "expired"} />
                {qr.phase === "expired" ? (
                  <button
                    type="button"
                    className="btn btn--primary qrbox__overlay"
                    onClick={() => dispatch({ type: "refresh" })}
                  >
                    <Icon name="refresh" />
                    Yeniden oluştur
                  </button>
                ) : null}
              </div>

              <p className="connect__count" aria-live="off">
                {qr.phase === "active" ? (
                  <>
                    <strong>{formatCountdown(qr.secondsLeft)}</strong> içinde tarayın
                  </>
                ) : (
                  "QR kodun süresi doldu"
                )}
              </p>

              <div className="connect__demo">
                <span className="connect__demo-label">Demo</span>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => dispatch({ type: "connect" })}
                >
                  Taramayı simüle et
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
