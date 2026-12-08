import { useCallback, useEffect, useState, type FormEvent } from "react";

import type { User } from "../../src/api-types.js";
import { App } from "./App.js";
import { Lines, MyLine } from "./Lines.js";

interface Me {
  user: User | null;
  needsSetup: boolean;
}

async function send(path: string, body: object = {}) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return (await res.json().catch(() => ({}))) as { message?: string; result?: string };
}

const values = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
};

function Fields({ named }: { named: boolean }) {
  return (
    <>
      {named && <input name="name" placeholder="Ad soyad" required />}
      <input name="email" type="email" placeholder="E-posta" required />
      <input name="password" type="password" placeholder="Parola" minLength={8} required />
    </>
  );
}

function Users({ me }: { me: User }) {
  const [users, setUsers] = useState<User[]>([]);
  const [note, setNote] = useState("");
  const load = useCallback(async () => {
    const res = await fetch("/api/users");
    if (res.ok) setUsers((await res.json()) as User[]);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <div className="gate">
      <h2>Kullanıcılar</h2>
      <ul>
        {users.map((u) => (
          <li key={u.id}>
            {u.name} · {u.email} · {u.role === "admin" ? "yönetici" : "danışman"}
            {u.id !== me.id && (
              <button
                onClick={() => {
                  if (!window.confirm(`${u.name} devre dışı bırakılsın mı?`)) return;
                  void send("/api/users/disable", { id: u.id }).then(load);
                }}
              >
                Devre dışı bırak
              </button>
            )}
          </li>
        ))}
      </ul>
      <form
        onSubmit={(e) => {
          const form = e.currentTarget;
          void send("/api/users", values(e)).then((r) => {
            setNote(r.message ?? "");
            if (r.result === "created") form.reset();
            return load();
          });
        }}
      >
        <Fields named />
        <select name="role">
          <option value="agent">Danışman</option>
          <option value="admin">Yönetici</option>
        </select>
        <button>Ekle</button>
      </form>
      <p>{note}</p>
    </div>
  );
}

export function Gate() {
  const [me, setMe] = useState<Me | null>(null);
  const [note, setNote] = useState("");
  const [page, setPage] = useState<"chats" | "follow" | "users" | "lines">("chats");
  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/me");
      if (res.ok) setMe((await res.json()) as Me);
    } catch {
      setNote("Panele ulaşılamıyor.");
    }
  }, []);
  useEffect(() => {
    void load();
    // Süresi dolan veya kapatılan oturum giriş ekranına döner.
    const timer = setInterval(() => void load(), 30_000);
    return () => clearInterval(timer);
  }, [load]);

  if (!me) return <p className="gate">{note || "…"}</p>;
  if (!me.user) {
    return (
      <form
        className="gate"
        key={me.needsSetup ? "setup" : "login"}
        onSubmit={(e) => {
          const input = values(e);
          void send(me.needsSetup ? "/api/setup" : "/api/login", input).then(async (r) => {
            setNote(r.message ?? "");
            if (r.result === "created") await send("/api/login", input);
            await load();
          });
        }}
      >
        <h2>{me.needsSetup ? "İlk yöneticiyi oluşturun" : "izgi girişi"}</h2>
        {me.needsSetup && (
          <input
            name="panelPassword"
            type="password"
            placeholder="Kurulum parolası (SANDBOX_PANEL_PASSWORD)"
            required
          />
        )}
        <Fields named={me.needsSetup} />
        <button>{me.needsSetup ? "Oluştur" : "Giriş yap"}</button>
        <p>{note}</p>
      </form>
    );
  }
  return (
    <div className="shell">
      <div className="userbar">
        <span>{me.user.name}</span>
        {me.user.role === "admin" &&
          (
            [
              ["chats", "Sohbetler"],
              ["follow", "Takip"],
              ["lines", "Hatlar"],
              ["users", "Kullanıcılar"],
            ] as const
          ).map(([key, label]) => (
            <button key={key} className={page === key ? "on" : ""} onClick={() => setPage(key)}>
              {label}
            </button>
          ))}
        <button onClick={() => void send("/api/logout").then(load)}>Çıkış</button>
      </div>
      {me.user.role !== "admin" ? (
        <MyLine />
      ) : page === "users" ? (
        <Users me={me.user} />
      ) : page === "lines" ? (
        <Lines />
      ) : (
        <App view={page} onChats={() => setPage("chats")} />
      )}
    </div>
  );
}
