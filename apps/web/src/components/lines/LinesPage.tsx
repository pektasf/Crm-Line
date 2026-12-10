import { useCallback, useEffect, useState } from "react";

import { formValues } from "../auth/Login";
import { waitingChats } from "../../domain/follow";
import { lineTone, statusLabel } from "../../domain/inbox";
import { navigate } from "../../lib/use-route";
import { api, type StateView, type User } from "../../services/api";
import { Icon } from "../ui/Icon";
import { ZohoCard } from "../zoho/ZohoCard";

const ACTIVE = ["WORKING", "STARTING", "SCAN_QR_CODE"];

/** Yönetici: danışman başına hat açar, QR okutur, bağlantıyı keser. */
export function LinesPage({ state, reload }: { state: StateView; reload: () => Promise<void> }) {
  const [users, setUsers] = useState<User[]>([]);
  const [note, setNote] = useState("");
  const [tick, setTick] = useState(0);
  const { lines } = state;
  const waiting = waitingChats(state.chats);

  const loadUsers = useCallback(() => api.users().then(setUsers, () => setUsers([])), []);
  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  // Bağlantı sırasında durum ve QR sık yenilenir.
  const pairing = lines.some((l) => l.status === "SCAN_QR_CODE" || l.status === "STARTING");
  useEffect(() => {
    if (!pairing) return;
    const timer = setInterval(() => {
      setTick((t) => t + 1);
      void reload();
    }, 5_000);
    return () => clearInterval(timer);
  }, [pairing, reload]);

  const act = async (task: Promise<{ ok: boolean }>) => {
    setNote("");
    const res = await task.catch(() => null);
    if (!res?.ok) setNote("İşlem yapılamadı.");
    await reload();
  };
  const free = users.filter((u) => !lines.some((l) => l.userId === u.id));

  return (
    <div className="page">
      <header className="page__head">
        <h1>WhatsApp hatları</h1>
        <p className="muted">Danışman başına bir hat. Bağlantı QR ile kurulur.</p>
      </header>
      {note && (
        <p className="alert" role="alert">
          {note}
        </p>
      )}

      <ZohoCard />

      <div className="linegrid">
        {lines.map((l) => {
          const active = ACTIVE.includes(l.status);
          const count = waiting.filter((c) => c.lineId === l.id).length;
          return (
            <article key={l.id} className={`card linecard line-tone-${lineTone(lines, l.id)}`}>
              <header>
                <h2>{l.name}</h2>
                <span className={l.status === "WORKING" ? "badge badge--ok" : "badge badge--bad"}>
                  {statusLabel(l.status)}
                </span>
              </header>
              <p className="muted">
                {count > 0 ? `${count} sohbet yanıt bekliyor` : "Bekleyen sohbet yok"}
              </p>
              {l.status === "SCAN_QR_CODE" && (
                <figure className="qr">
                  <img src={`/api/lines/${l.id}/qr?t=${tick}`} alt="WhatsApp bağlantı QR kodu" />
                  <figcaption>Telefonda WhatsApp → Bağlı cihazlar → Cihaz bağla</figcaption>
                </figure>
              )}
              <div className="linecard__actions">
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    sessionStorage.setItem("izgi-hat", l.id);
                    navigate("#/inbox");
                  }}
                >
                  <Icon name="inbox" /> Sohbetleri izle
                </button>
                <button
                  type="button"
                  className={active ? "btn btn--danger" : "btn btn--primary"}
                  onClick={() => {
                    if (!active) return void act(api.connectLine(l.id));
                    if (window.confirm(`${l.name} bağlantısı kesilsin mi?`)) {
                      void act(api.disconnectLine(l.id));
                    }
                  }}
                >
                  <Icon name={active ? "close" : "qr"} />
                  {active ? "Bağlantıyı kes" : "Hat bağla"}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <form
        className="card inlineform"
        onSubmit={(e) => {
          const { userId } = formValues(e);
          if (userId) void act(api.createLine(userId));
        }}
      >
        <label>
          Hattı olmayan kullanıcı
          <select name="userId" disabled={free.length === 0}>
            {free.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </label>
        <button className="btn btn--primary" disabled={free.length === 0}>
          <Icon name="plus" /> Bu kullanıcıya hat aç
        </button>
      </form>
    </div>
  );
}
