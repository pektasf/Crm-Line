import { ago, lineOk, shortDuration, sortActivity } from "../../domain/activity";
import { lineSummaries, waited, waitingChats } from "../../domain/follow";
import { chatTitle, lineTone, statusLabel } from "../../domain/inbox";
import { inboxHash } from "../../lib/route";
import { navigate } from "../../lib/use-route";
import type { StateView } from "../../services/api";
import { useActivity } from "../../state/use-activity";
import { Wait } from "../ui/Wait";
import { OpsPanel } from "./OpsPanel";

/** Yönetici: hangi hatta kim, ne kadardır yanıt bekliyor. */
export function FollowPage({ state }: { state: StateView }) {
  const { lines, chats } = state;
  const { rows: people } = useActivity(state);
  const waiting = waitingChats(chats);
  const overdue = waiting.filter((c) => waited(c.waitingSince).level === "overdue").length;
  const online = lines.filter((l) => l.status === "WORKING").length;
  const lineName = (id: string) => lines.find((l) => l.id === id)?.name ?? "Hat";
  const openLine = (id: string) => {
    sessionStorage.setItem("izgi-hat", id);
    navigate("#/inbox");
  };

  return (
    <div className="page">
      <header className="page__head">
        <h1>Takip</h1>
        <p className="muted">Kimin ne kadardır yanıt beklediği, en uzun bekleyen önde.</p>
      </header>

      <div className="stats">
        <div className="card stat">
          <span>Yanıt bekleyen</span>
          <b>{waiting.length}</b>
        </div>
        <div className={overdue > 0 ? "card stat stat--bad" : "card stat"}>
          <span>1 saati geçen</span>
          <b>{overdue}</b>
        </div>
        <div className="card stat">
          <span>En uzun bekleme</span>
          <b>{waiting[0] ? waited(waiting[0].waitingSince).text : "—"}</b>
        </div>
        <div className={online < lines.length ? "card stat stat--bad" : "card stat"}>
          <span>Bağlı hat</span>
          <b>
            {online}/{lines.length}
          </b>
        </div>
      </div>

      <section className="card tablecard">
        <h2>Hatlar</h2>
        <table>
          <thead>
            <tr>
              <th>Hat</th>
              <th>Durum</th>
              <th>Bekleyen</th>
              <th>En uzun bekleme</th>
            </tr>
          </thead>
          <tbody>
            {lineSummaries(lines, chats).map((l) => (
              <tr key={l.id} className={`line-tone-${lineTone(lines, l.id)}`}>
                <td>
                  <button type="button" className="link" onClick={() => openLine(l.id)}>
                    {l.name}
                  </button>
                </td>
                <td>
                  <span className={l.status === "WORKING" ? "badge badge--ok" : "badge badge--bad"}>
                    {statusLabel(l.status)}
                  </span>
                </td>
                <td>{l.waiting}</td>
                <td>{l.since ? <Wait since={l.since} /> : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card tablecard">
        <h2>Kullanıcılar</h2>
        {!people || people.length === 0 ? (
          <p className="muted pad">Kullanıcı bilgisi yok.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Kişi</th>
                <th>Hat</th>
                <th>Son görülme</th>
                <th>Bekleyen</th>
                <th>En uzun bekleme</th>
                <th>Bugün gön./alın.</th>
                <th>İlk yanıt (7 g)</th>
              </tr>
            </thead>
            <tbody>
              {sortActivity(people)
                .filter((u) => !u.suspended && u.lineId)
                .map((u) => (
                  <tr key={u.id}>
                    <td>{u.name}</td>
                    <td>
                      <span className={lineOk(u) ? "badge badge--ok" : "badge badge--bad"}>
                        {statusLabel(u.lineStatus ?? "")}
                      </span>
                    </td>
                    <td>{ago(u.lastSeenAt)}</td>
                    <td>{u.waitingChats}</td>
                    <td>{u.longestWaitingSince ? <Wait since={u.longestWaitingSince} /> : "—"}</td>
                    <td>
                      {u.sentToday} / {u.receivedToday}
                    </td>
                    <td>{shortDuration(u.avgFirstResponseSec)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}
      </section>

      <OpsPanel state={state} />

      <section className="card tablecard">
        <h2>Yanıt bekleyenler</h2>
        {waiting.length === 0 ? (
          <p className="muted pad">Yanıt bekleyen sohbet yok.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Kişi</th>
                <th>Hat</th>
                <th>Sahip</th>
                <th>Zoho Lead</th>
                <th>Bekleme</th>
              </tr>
            </thead>
            <tbody>
              {waiting.map((c) => (
                <tr key={c.id} className={`line-tone-${lineTone(lines, c.lineId)}`}>
                  <td>
                    <a className="link" href={inboxHash(c.id)}>
                      {chatTitle(c)}
                    </a>
                  </td>
                  <td>
                    <span className="linetag">{lineName(c.lineId)}</span>
                  </td>
                  <td>{c.owner ?? "—"}</td>
                  <td>{c.lead ?? "bağlı değil"}</td>
                  <td>
                    <Wait since={c.waitingSince} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
