import type { Line, LineStatus } from "../../domain/types";
import { navigate } from "../../lib/use-route";
import { useWorkspace } from "../../state/workspace";
import { Icon } from "../ui/Icon";
import { StatusPill, type PillTone } from "../ui/StatusPill";

const STATUS_TEXT: Record<LineStatus, string> = {
  connected: "Bağlı",
  disconnected: "Koptu",
  restricted: "Kısıtlı",
  pending: "Bekliyor",
};

const STATUS_TONE: Record<LineStatus, PillTone> = {
  connected: "ok",
  disconnected: "bad",
  restricted: "warn",
  pending: "neutral",
};

function Sparkline({ hourly }: { hourly: number[] }) {
  const max = Math.max(1, ...hourly);
  return (
    <div className="sparkline" aria-hidden="true">
      {hourly.map((value, index) => (
        <span
          key={index}
          className={value > 0 ? "sparkline__bar is-on" : "sparkline__bar"}
          style={{ height: `${Math.max(8, (value / max) * 100)}%` }}
        />
      ))}
    </div>
  );
}

function LineCard({ line }: { line: Line }) {
  const connected = line.status === "connected";
  return (
    <article className={connected ? "linecard" : "linecard linecard--bad"}>
      <div className="linecard__main">
        <div className="linecard__top">
          <h3 className="linecard__name">{line.label}</h3>
          <StatusPill tone={STATUS_TONE[line.status]}>{STATUS_TEXT[line.status]}</StatusPill>
          <span className="linecard__phone">{line.phoneMasked}</span>
        </div>
        <p className="linecard__hint">{line.hint}</p>
        <dl className="linecard__stats">
          <div>
            <dt>Bugün</dt>
            <dd>{line.messagesToday} mesaj</dd>
          </div>
          <div>
            <dt>Son mesaj</dt>
            <dd>{line.lastMessageAt}</dd>
          </div>
          <div>
            <dt>Kanal</dt>
            <dd>WhatsApp</dd>
          </div>
        </dl>
      </div>

      <div className="linecard__side">
        <Sparkline hourly={line.hourly} />
        <div className="linecard__actions">
          {connected ? (
            <button type="button" className="btn btn--danger" disabled title="Demo">
              Bağlantıyı kes
            </button>
          ) : (
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => navigate("#/connect")}
            >
              <Icon name="refresh" />
              Yeniden bağla
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export function LinesPage() {
  const { lines } = useWorkspace();
  const connected = lines.filter((line) => line.status === "connected").length;

  return (
    <div className="page">
      <header className="pagehead">
        <div>
          <h1 className="pagehead__title">Hatlar</h1>
          <p className="pagehead__sub">
            WhatsApp bağlantıları ve hat sağlığı. Bu ekran salt okunurdur.
          </p>
        </div>
        <button type="button" className="btn btn--primary" onClick={() => navigate("#/connect")}>
          <Icon name="plus" />
          Hat bağla
        </button>
      </header>

      <div className="kpis">
        <div className="kpi">
          <span className="kpi__label">Bağlı hat</span>
          <span className="kpi__value">{connected}</span>
          <span className="kpi__hint">{lines.length} tanımlı hat</span>
        </div>
        <div className="kpi">
          <span className="kpi__label">Bugün gelen</span>
          <span className="kpi__value">42</span>
          <span className="kpi__hint">08:00 – 12:04 arası</span>
        </div>
        <div className="kpi">
          <span className="kpi__label">Son senkron</span>
          <span className="kpi__value">12:04</span>
          <span className="kpi__hint">otomatik yenilenir</span>
        </div>
      </div>

      <div className="lines">
        {lines.map((line) => (
          <LineCard key={line.id} line={line} />
        ))}

        <button type="button" className="addline" onClick={() => navigate("#/connect")}>
          <span className="addline__icon">
            <Icon name="plus" />
          </span>
          <span>
            <strong>Yeni hat bağla</strong>
            <span className="muted small">QR ile WhatsApp bağlı cihaz ekle</span>
          </span>
        </button>
      </div>

      <p className="footnote">
        Bir hat koptuğunda yeniden bağlanma otomatik yapılmaz; QR ekranından elle bağlanır.
        Numara ve mesaj sayıları temsilidir.
      </p>
    </div>
  );
}
