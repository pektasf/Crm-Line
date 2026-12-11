import { useMemo, useState } from "react";

import { ago, shortDuration, sortActivity } from "../../domain/activity";
import { waitingChats } from "../../domain/follow";
import { chatTitle, lineTone, statusLabel } from "../../domain/inbox";
import { filterRadar, radarRows, radarSummary, type RadarRow } from "../../domain/radar";
import { limitStaff } from "../../domain/users";
import { Avatar } from "../ui/Avatar";
import { inboxHash, viewHash } from "../../lib/route";
import type { StateView } from "../../services/api";
import { useActivity } from "../../state/use-activity";
import { useFirstResponse } from "../../state/use-reports";
import { EmptyState } from "../ui/EmptyState";
import { Icon } from "../ui/Icon";
import { LineStatus } from "../ui/LineStatus";
import { Wait } from "../ui/Wait";

/** İlk yanıt ortalaması kullanıcı bazlıdır (hat sahibi değişince yanıltabilir); başlıkta söylenir. */
const FIRST_RESPONSE_NOTE = "İlk yanıt ortalaması kullanıcı bazlıdır, hat bazlı değildir";

/** Temsilci ve hat hücresi: sahip adı (ortak hat / bilinmiyor) + Hatlar'a giden hat adı. */
function RadarOwnerCell({ row }: { row: RadarRow }) {
  const { owner } = row;
  return (
    <span className="person">
      <Avatar name={row.ownerName || row.name} size="sm" />
      <span className="radar__who">
        {owner.kind === "unknown" ? (
          <span className="radar__owner muted">
            —<span className="sr-only"> kullanıcı bilgisi alınamadı</span>
          </span>
        ) : (
          <span className="radar__owner cell-clip" title={row.ownerName}>
            {row.ownerName}
          </span>
        )}
        {owner.kind === "user" && owner.suspended && (
          <span className="badge badge--neutral radar__flag">askıda</span>
        )}
        <a
          className="cell-sub cell-clip radar__line"
          href={viewHash("lines")}
          title={`${row.name}: Hatlar sayfasında gör`}
        >
          {row.name}
        </a>
      </span>
    </span>
  );
}

/** Bağlantı durumu: nokta + metin (renk tek başına anlam taşımaz; ton lineStatusTone). */
function RadarStatus({ row }: { row: RadarRow }) {
  return (
    <span className={`radar__status radar__status--${row.tone}`}>
      <span className="radar__dot" aria-hidden="true" />
      {statusLabel(row.status)}
    </span>
  );
}

/** Bekleyen: "N bekleyen · M ≥60 dk" (yoksa ≥15 dk) + en uzun bekleme rozeti. */
function RadarWaiting({ row }: { row: RadarRow }) {
  if (row.waiting === 0 || !row.since) return <span className="muted">Bekleyen yok</span>;
  const extra =
    row.overdue > 0 ? ` · ${row.overdue} ≥60 dk` : row.late > 0 ? ` · ${row.late} ≥15 dk` : "";
  return (
    <span className="radar__wait">
      <span className="radar__count">
        {row.waiting} bekleyen{extra}
      </span>
      <Wait since={row.since} compact />
    </span>
  );
}

/**
 * Yönetici takip panosu, "Ekip ve hat radarı" (ADR-022 dilim 6, S8/S9): özet şeridi, hat radarı
 * tablosu, yanıt bekleyenler ve kullanıcılar. Eylem içermez; yalnız gezinme (sözleşme §5.1).
 */
export function FollowPage({
  state,
  offline = false,
  onWatchLine,
}: {
  state: StateView;
  offline?: boolean;
  /**
   * "Hattı izle": Panel'deki ortak kurucu (hat süzgeci + diğer süzgeçleri temizle + #/inbox).
   * Sohbet otomatik açılmaz (K44).
   */
  onWatchLine: (id: string) => void;
}) {
  const { lines, chats } = state;
  const { rows: people, failed, reload } = useActivity(state);
  const { data: firstResponse } = useFirstResponse();
  const [query, setQuery] = useState("");
  const waiting = waitingChats(chats);
  const lineName = (id: string) => lines.find((l) => l.id === id)?.name ?? "Hat";
  const staff = people ? sortActivity(people).filter((u) => !u.suspended && u.lineId) : null;
  const { shown: staffShown, hidden: staffHidden } = limitStaff(staff ?? []);
  const radar = useMemo(() => radarRows(lines, chats, people), [lines, chats, people]);
  const summary = radarSummary(radar);
  const shownRadar = useMemo(() => filterRadar(radar, query), [radar, query]);
  const median = firstResponse?.medianSec ?? null;
  const alertTone = summary.overdue > 0 ? "danger" : summary.late > 0 ? "caution" : "neutral";

  return (
    <div className={offline ? "page page--stale" : "page"}>
      <header className="pagehead">
        <div className="pagehead__text">
          <h1 className="pagehead__title">Ekip ve hat radarı</h1>
          <p className="pagehead__sub">
            Hatların bağlantısı, yanıt bekleyen sohbetler ve ilk yanıt süresi
          </p>
        </div>
        <dl className="radarstrip">
          <div className="radarstrip__item">
            <dt>Bağlı hat</dt>
            <dd className={summary.online < summary.total ? "radarstrip__value--warn" : undefined}>
              {summary.online} / {summary.total}
            </dd>
          </div>
          <div className="radarstrip__item">
            <dt>Bekleme uyarısı</dt>
            <dd className={`radarstrip__value--${alertTone}`}>
              {summary.late} sohbet
              {summary.overdue > 0 && (
                <span className="radarstrip__sub"> · {summary.overdue} ≥60 dk</span>
              )}
            </dd>
          </div>
          {median !== null && (
            <div className="radarstrip__item">
              <dt>İlk yanıt medyanı (7 g)</dt>
              <dd>{shortDuration(median)}</dd>
            </div>
          )}
        </dl>
      </header>

      <section className="card tablecard radar" aria-labelledby="follow-radar">
        <header className="cardhead">
          <div>
            <h2 id="follow-radar">Hatlar</h2>
            <p>Bağlı olmayan ve en geciken önde. {FIRST_RESPONSE_NOTE}.</p>
          </div>
          {lines.length > 0 && (
            <label className="search radar__search">
              <Icon name="search" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Temsilci veya hat ara"
                aria-label="Temsilci veya hat ara"
              />
            </label>
          )}
        </header>
        {lines.length === 0 ? (
          <EmptyState
            compact
            icon="phone"
            title="Henüz hat yok"
            description="Her danışmana bir hat açılır; bağlantı QR ile kurulur."
          >
            <a className="btn btn--sm" href={viewHash("lines")}>
              Hatlara git
            </a>
          </EmptyState>
        ) : shownRadar.length === 0 ? (
          <EmptyState
            compact
            icon="search"
            title="Eşleşen hat yok"
            description="Aramayı temsilci ya da hat adıyla değiştirin."
          />
        ) : (
          <div className="tablecard__scroll">
            <table className="datatable radar__table">
              <thead>
                <tr>
                  <th scope="col">Temsilci ve hat</th>
                  <th scope="col">Bağlantı durumu</th>
                  <th scope="col" className="num" title={FIRST_RESPONSE_NOTE}>
                    İlk yanıt ort. (7 g)
                    <span className="sr-only">. {FIRST_RESPONSE_NOTE}</span>
                  </th>
                  <th scope="col">Bekleyen (bekleme uyarısı)</th>
                  <th scope="col" className="act">
                    <span className="sr-only">Hattı izle</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shownRadar.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">
                      <RadarOwnerCell row={r} />
                    </th>
                    <td>
                      <RadarStatus row={r} />
                    </td>
                    <td className="num" title={FIRST_RESPONSE_NOTE}>
                      {shortDuration(r.avgFirstResponseSec)}
                    </td>
                    <td>
                      <RadarWaiting row={r} />
                    </td>
                    <td className="act">
                      <button
                        type="button"
                        className="btn btn--sm"
                        title={`${r.name} sohbetlerini gelen kutusunda göster`}
                        onClick={() => onWatchLine(r.id)}
                      >
                        <Icon name="inbox" /> Hattı izle
                        <span className="sr-only">: {r.name}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card tablecard" aria-labelledby="follow-waiting">
        <header className="cardhead">
          <div>
            <h2 id="follow-waiting">Yanıt bekleyenler</h2>
            <p>En uzun bekleyen önde</p>
          </div>
          {waiting.length > 0 && <span className="badge badge--neutral">{waiting.length}</span>}
        </header>
        {waiting.length === 0 ? (
          <EmptyState
            compact
            icon="check"
            title="Yanıt bekleyen sohbet yok"
            description="Yeni gelen mesajlar en uzun bekleyen önde burada listelenir."
          />
        ) : (
          <div className="tablecard__scroll">
            <table className="datatable">
              <thead>
                <tr>
                  <th scope="col">Kişi</th>
                  <th scope="col">Hat</th>
                  <th scope="col">Sahip</th>
                  <th scope="col">Zoho Lead</th>
                  <th scope="col">Bekleme</th>
                  <th scope="col" className="act">
                    <span className="sr-only">Eylem</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {waiting.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <a className="link cell-clip" href={inboxHash(c.id)} title={chatTitle(c)}>
                        {chatTitle(c)}
                      </a>
                    </td>
                    <td>
                      <span className={`linepill line-tone-${lineTone(lines, c.lineId)}`}>
                        <span className="linepill__name">{lineName(c.lineId)}</span>
                      </span>
                    </td>
                    <td>
                      <span className="cell-clip">{c.owner ?? "—"}</span>
                    </td>
                    <td>
                      <span className={c.lead ? "cell-clip" : "cell-clip muted"}>
                        {c.lead ?? "bağlı değil"}
                      </span>
                    </td>
                    <td>
                      <Wait since={c.waitingSince} />
                    </td>
                    <td className="act">
                      <a
                        className="btn btn--sm"
                        href={inboxHash(c.id)}
                        aria-label={`${chatTitle(c)} sohbetini aç`}
                      >
                        Aç
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card tablecard" aria-labelledby="follow-people">
        <header className="cardhead">
          <div>
            <h2 id="follow-people">Kullanıcılar</h2>
            <p>Danışman başına bugün</p>
          </div>
          {staffHidden > 0 && (
            <a className="btn btn--sm" href={viewHash("users")}>
              Tümü
            </a>
          )}
        </header>
        {failed && !people ? (
          <EmptyState
            compact
            alert
            icon="alert"
            title="Kullanıcı bilgisi alınamadı"
            description="Takip verisi sunucudan okunamadı."
          >
            <button type="button" className="btn btn--sm" onClick={() => void reload()}>
              <Icon name="refresh" /> Yeniden dene
            </button>
          </EmptyState>
        ) : !staff || staff.length === 0 ? (
          <EmptyState
            compact
            icon="users"
            title="Kullanıcı bilgisi yok"
            description="Hattı olan etkin kullanıcı burada listelenir."
          />
        ) : (
          <div className="tablecard__scroll">
            <table className="datatable">
              <thead>
                <tr>
                  <th scope="col">Kişi</th>
                  <th scope="col">Hat durumu</th>
                  <th scope="col">Son görülme</th>
                  <th scope="col" className="num">
                    Bekleyen
                  </th>
                  <th scope="col">En uzun bekleme</th>
                  <th scope="col" className="num">
                    Bugün gön./alın.
                  </th>
                  <th scope="col" className="num">
                    İlk yanıt (7 g)
                  </th>
                </tr>
              </thead>
              <tbody>
                {staffShown.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <span className="person">
                        <Avatar name={u.name} size="sm" />
                        <a className="link cell-clip" href={viewHash("users")} title={u.name}>
                          {u.name}
                        </a>
                      </span>
                    </td>
                    <td>{u.lineStatus ? <LineStatus status={u.lineStatus} /> : "—"}</td>
                    <td>{ago(u.lastSeenAt)}</td>
                    <td className="num">{u.waitingChats}</td>
                    <td>{u.longestWaitingSince ? <Wait since={u.longestWaitingSince} /> : "—"}</td>
                    <td className="num">
                      {u.sentToday} / {u.receivedToday}
                    </td>
                    <td className="num">{shortDuration(u.avgFirstResponseSec)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
