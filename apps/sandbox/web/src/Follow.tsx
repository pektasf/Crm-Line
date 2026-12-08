import type { ChatView, LineView } from "../../src/api-types.js";
import { lineSummaries, waited, waitingChats } from "../../src/follow.js";
import { STATUS } from "./Lines.js";

export function Wait({ since }: { since: string }) {
  const { text, level } = waited(since);
  return <span className={`wait ${level}`}>{text}</span>;
}

/** Yönetici: hangi hatta kim, ne kadardır yanıt bekliyor. */
export function Follow({
  lines,
  chats,
  onChat,
  onLine,
}: {
  lines: LineView[];
  chats: ChatView[];
  onChat: (id: string) => void;
  onLine: (id: string) => void;
}) {
  const waiting = waitingChats(chats);
  const lineName = (id: string) => lines.find((l) => l.id === id)?.name ?? "";

  return (
    <div className="follow">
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
            <tr key={l.id}>
              <td>
                <button className="link" onClick={() => onLine(l.id)}>
                  {l.name}
                </button>
              </td>
              <td className={l.status === "WORKING" ? "ok" : "bad"}>
                {STATUS[l.status] ?? l.status}
              </td>
              <td>{l.waiting}</td>
              <td>{l.since ? <Wait since={l.since} /> : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Yanıt bekleyenler ({waiting.length})</h2>
      {waiting.length === 0 ? (
        <p className="muted">Yanıt bekleyen sohbet yok.</p>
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
              <tr key={c.id}>
                <td>
                  <button className="link" onClick={() => onChat(c.id)}>
                    {c.name ?? c.ref.split("@")[0]}
                  </button>
                </td>
                <td>{lineName(c.lineId)}</td>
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
    </div>
  );
}
