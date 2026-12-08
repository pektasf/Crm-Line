import { useCallback, useEffect, useState } from "react";

import type { LineView, StateView, User } from "../../src/api-types.js";

export const STATUS: Record<string, string> = {
  WORKING: "Bağlı",
  SCAN_QR_CODE: "QR bekleniyor",
  STARTING: "Başlıyor",
  STOPPED: "Kapalı",
  NONE: "Bağlanmadı",
  FAILED: "Başarısız",
  UNREACHABLE: "WAHA'ya ulaşılamıyor",
};

const post = (path: string, body: object) =>
  fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

/** Yönetici: danışman başına hat açar, QR okutur, bağlantıyı keser. */
export function Lines() {
  const [lines, setLines] = useState<LineView[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [note, setNote] = useState("");
  const [tick, setTick] = useState(0);

  const load = useCallback(async () => {
    try {
      const [l, u] = await Promise.all([fetch("/api/lines"), fetch("/api/users")]);
      if (l.ok) setLines((await l.json()) as LineView[]);
      if (u.ok) setUsers((await u.json()) as User[]);
      setTick((t) => t + 1);
    } catch {
      setNote("Panele ulaşılamıyor.");
    }
  }, []);
  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 5000);
    return () => clearInterval(timer);
  }, [load]);

  const act = async (path: string, body: object) => {
    setNote("");
    const res = await post(path, body).catch(() => null);
    if (!res?.ok) setNote("İşlem yapılamadı.");
    await load();
  };
  const free = users.filter((u) => !lines.some((l) => l.userId === u.id));

  return (
    <div className="gate">
      <h2>Hatlar</h2>
      <ul>
        {lines.map((l) => {
          const connected = ["WORKING", "STARTING", "SCAN_QR_CODE"].includes(l.status);
          return (
            <li key={l.id}>
              <b>{l.name}</b> · {STATUS[l.status] ?? l.status}{" "}
              <button
                onClick={() => {
                  if (connected && !window.confirm(`${l.name} bağlantısı kesilsin mi?`)) return;
                  void act(`/api/lines/${connected ? "disconnect" : "connect"}`, { id: l.id });
                }}
              >
                {connected ? "Bağlantıyı kes" : "Hat bağla"}
              </button>
              {l.status === "SCAN_QR_CODE" && (
                <p>
                  {l.name} telefonunda WhatsApp → Bağlı cihazlar → Cihaz bağla
                  <br />
                  <img src={`/api/lines/${l.id}/qr?t=${tick}`} alt="QR" width={264} height={264} />
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const userId = new FormData(e.currentTarget).get("userId");
          if (userId) void act("/api/lines", { userId });
        }}
      >
        <select name="userId">
          {free.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
        <button disabled={free.length === 0}>Bu kullanıcıya hat aç</button>
      </form>
      <p>{note}</p>
    </div>
  );
}

/** Danışman: yalnız kendi hattının bağlantı durumu (K36). */
export function MyLine() {
  const [lines, setLines] = useState<LineView[] | null>(null);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const load = () =>
      fetch("/api/state")
        .then(async (res) => {
          if (!res.ok) throw new Error(String(res.status));
          setLines(((await res.json()) as StateView).lines);
          setOffline(false);
        })
        .catch(() => setOffline(true));
    void load();
    const timer = setInterval(() => void load(), 5000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="gate">
      <h2>Hattım</h2>
      {offline && <p className="bad">Panele ulaşılamıyor.</p>}
      {lines?.length === 0 && <p>Size henüz hat açılmadı; yöneticinize başvurun.</p>}
      <ul>
        {lines?.map((l) => (
          <li key={l.id}>
            <b>{l.name}</b> · {offline ? "bilinmiyor" : (STATUS[l.status] ?? l.status)}
          </li>
        ))}
      </ul>
    </div>
  );
}
