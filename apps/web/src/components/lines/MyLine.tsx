import { useEffect, useState } from "react";

import { statusLabel } from "../../domain/inbox";
import { api, type LineView } from "../../services/api";
import { Mark } from "../ui/Mark";
import { ChangePassword } from "../users/ChangePassword";

/** Danışman: yalnız kendi hattının bağlantı durumu (K36). */
export function MyLine({ name, onLogout }: { name: string; onLogout: () => void }) {
  const [lines, setLines] = useState<LineView[] | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const load = () =>
      api.state(null, false).then(
        (state) => {
          setLines(state.lines);
          setOffline(false);
        },
        () => setOffline(true),
      );
    void load();
    const timer = setInterval(() => void load(), 5_000);
    return () => clearInterval(timer);
  }, []);

  return (
    <main className="login">
      <div className="card login__card">
        <span className="logo" aria-hidden="true">
          <Mark />
        </span>
        <h1>Hattım</h1>
        <p className="muted">{name}</p>
        {offline && <p className="alert">Panele ulaşılamıyor.</p>}
        {lines?.length === 0 && <p>Size henüz hat açılmadı; yöneticinize başvurun.</p>}
        {lines?.map((l) => (
          <p key={l.id}>
            <span
              className={
                !offline && l.status === "WORKING" ? "badge badge--ok" : "badge badge--bad"
              }
            >
              {offline ? "Bilinmiyor" : statusLabel(l.status)}
            </span>
          </p>
        ))}
        <ChangePassword />
        <button type="button" className="btn" onClick={onLogout}>
          Çıkış
        </button>
      </div>
    </main>
  );
}
