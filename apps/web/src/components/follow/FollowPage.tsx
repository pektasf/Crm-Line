import { ago, shortDuration, sortActivity } from "../../domain/activity";
import { lineSummaries, waited, waitingChats } from "../../domain/follow";
import { chatTitle, lineTone } from "../../domain/inbox";
import { limitStaff } from "../../domain/users";
import { Avatar } from "../ui/Avatar";
import { inboxHash, viewHash } from "../../lib/route";
import { navigate } from "../../lib/use-route";
import type { StateView } from "../../services/api";
import { useActivity } from "../../state/use-activity";
import { EmptyState } from "../ui/EmptyState";
import { Icon } from "../ui/Icon";
import { Kpi, type KpiTone } from "../ui/Kpi";
import { LineStatus } from "../ui/LineStatus";
import { Wait } from "../ui/Wait";
import { OpsPanel } from "./OpsPanel";

const LEVEL_TONE: Record<string, KpiTone> = {
  fresh: "neutral",
  late: "caution",
  overdue: "danger",
};

/** Yönetici: hangi hatta kim, ne kadardır yanıt bekliyor (aşama 2 yerleşimi). */
export function FollowPage({ state, offline = false }: { state: StateView; offline?: boolean }) {
  const { lines, chats } = state;
  const { rows: people, failed, reload } = useActivity(state);
  const waiting = waitingChats(chats);
  const overdue = waiting.filter((c) => waited(c.waitingSince).level === "overdue").length;
  const longest = waiting[0] ? waited(waiting[0].waitingSince) : null;
  const online = lines.filter((l) => l.status === "WORKING").length;
  const lineName = (id: string) => lines.find((l) => l.id === id)?.name ?? "Hat";
  const openLine = (id: string) => {
    sessionStorage.setItem("izgi-hat", id);
    navigate("#/inbox");
  };
  const staff = people ? sortActivity(people).filter((u) => !u.suspended && u.lineId) : null;
  const { shown: staffShown, hidden: staffHidden } = limitStaff(staff ?? []);

  return (
    <div className={offline ? "page page--stale" : "page"}>
      <h1 className="sr-only">Takip</h1>

      <div className="stats">
        <Kpi label="Yanıt bekleyen" value={waiting.length} icon="clock" />
        <Kpi
          label="1 saati geçen"
          value={overdue}
          icon="alert"
          tone={overdue > 0 ? "danger" : "neutral"}
        />
        <Kpi
          label="En uzun bekleme"
          value={longest ? longest.text : "—"}
          icon="clock"
          tone={(longest && LEVEL_TONE[longest.level]) || "neutral"}
        />
        <Kpi
          label="Bağlı hat"
          value={online}
          suffix={`/ ${lines.length}`}
          icon="phone"
          tone={online < lines.length ? "warn" : "neutral"}
        />
      </div>

      <div className="split">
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
                    <th>Kişi</th>
                    <th>Hat</th>
                    <th>Sahip</th>
                    <th>Zoho Lead</th>
                    <th>Bekleme</th>
                    <th className="act">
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

        <section className="card tablecard" aria-labelledby="follow-lines">
          <header className="cardhead">
            <div>
              <h2 id="follow-lines">Hatlar</h2>
              <p>Hat başına bekleyen</p>
            </div>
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
          ) : (
            <div className="tablecard__scroll">
              <table className="datatable">
                <thead>
                  <tr>
                    <th>Hat</th>
                    <th>Durum</th>
                    <th className="num">Bekl.</th>
                    <th>En uzun</th>
                  </tr>
                </thead>
                <tbody>
                  {lineSummaries(lines, chats).map((l) => (
                    <tr key={l.id}>
                      <td>
                        <button
                          type="button"
                          className={`linepill linepill--btn line-tone-${lineTone(lines, l.id)}`}
                          title={`${l.name} sohbetlerini gelen kutusunda göster`}
                          onClick={() => openLine(l.id)}
                        >
                          <span className="linepill__name">{l.name}</span>
                        </button>
                      </td>
                      <td>
                        <LineStatus status={l.status} />
                      </td>
                      <td className="num">{l.waiting}</td>
                      <td>{l.since ? <Wait since={l.since} compact /> : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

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
                  <th>Kişi</th>
                  <th>Hat durumu</th>
                  <th>Son görülme</th>
                  <th className="num">Bekleyen</th>
                  <th>En uzun bekleme</th>
                  <th className="num">Bugün gön./alın.</th>
                  <th className="num">İlk yanıt (7 g)</th>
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

      <OpsPanel state={state} offline={offline} />
    </div>
  );
}
