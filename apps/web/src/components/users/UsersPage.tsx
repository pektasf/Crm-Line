import { useState } from "react";

import { ago, lineOk, shortDuration, sortActivity } from "../../domain/activity";
import { statusLabel } from "../../domain/inbox";
import { navigate } from "../../lib/use-route";
import { api, type StateView, type User, type UserActivityView } from "../../services/api";
import { useActivity } from "../../state/use-activity";
import { formValues } from "../auth/Login";
import { Avatar } from "../ui/Avatar";
import { Wait } from "../ui/Wait";
import { ChangePassword } from "./ChangePassword";
import "./users.css";

const ROLE = { admin: "Yönetici", agent: "Danışman" } as const;

/** Yönetici: kullanıcıları yönetir ve izler (K38, ADR-016). */
export function UsersPage({ me, state }: { me: User; state: StateView | null }) {
  const { rows, failed, reload } = useActivity(state);
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  // Geçici parola yalnız bir kez gösterilir; sayfadan ayrılınca kaybolur.
  const [secret, setSecret] = useState<{ name: string; password: string } | null>(null);

  const run = async (action: Promise<{ message?: string }>) => {
    const res = await action;
    setNote(res.message ?? "");
    await reload();
  };

  const seeChats = (u: UserActivityView) => {
    if (!u.lineId) return;
    sessionStorage.setItem("izgi-hat", u.lineId);
    sessionStorage.removeItem("izgi-sahip");
    navigate("#/inbox");
  };

  // Zoho'da sahibi olduğu sohbetler (sohbet sahibi görünümü).
  const seeOwned = (u: UserActivityView) => {
    sessionStorage.setItem("izgi-sahip", u.name);
    sessionStorage.removeItem("izgi-hat");
    navigate("#/inbox");
  };

  const reset = async (u: UserActivityView) => {
    const given = window.prompt(
      `${u.name} için yeni parola (en az 8 karakter). Boş bırakırsanız geçici parola üretilir.`,
    );
    if (given === null) return;
    const res = await api.resetPassword(u.id, given.trim());
    setNote(res.message ?? "");
    setSecret(res.temporaryPassword ? { name: u.name, password: res.temporaryPassword } : null);
    await reload();
  };

  return (
    <div className="page">
      <header className="page__head">
        <h1>Kullanıcılar</h1>
        <p className="muted">
          Yönetici her sohbeti izler; danışman yalnız kendi hattını görür. Süreler mesaj metni
          okunmadan hesaplanır.
        </p>
      </header>

      {secret && (
        <div className="card secret" role="alert">
          <p>
            <b>{secret.name}</b> için geçici parola (yalnız şimdi görünür; kullanıcıya iletin,
            girişten sonra kendisi değiştirsin):
          </p>
          <code>{secret.password}</code>
          <button type="button" className="btn" onClick={() => setSecret(null)}>
            Kapat
          </button>
        </div>
      )}
      {failed && <p className="alert">Kullanıcı bilgisi alınamadı.</p>}

      <section className="card tablecard">
        <table className="users">
          <thead>
            <tr>
              <th>Kişi</th>
              <th>Hat</th>
              <th>Son görülme</th>
              <th>Açık</th>
              <th>Bekleyen</th>
              <th>En uzun</th>
              <th>Bugün gön./alın.</th>
              <th>İlk yanıt (7 g)</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {sortActivity(rows ?? []).map((u) => (
              <tr key={u.id} className={u.suspended ? "row--off" : undefined}>
                <td>
                  <span className="person">
                    <Avatar name={u.name} size="sm" />
                    <span>
                      {u.name}
                      <br />
                      <span className="muted">
                        {u.email} · {ROLE[u.role]}
                        {u.suspended && " · askıda"}
                      </span>
                    </span>
                  </span>
                </td>
                <td>
                  {u.lineStatus ? (
                    <span className={lineOk(u) ? "badge badge--ok" : "badge badge--bad"}>
                      {statusLabel(u.lineStatus)}
                    </span>
                  ) : (
                    <span className="muted">hat yok</span>
                  )}
                </td>
                <td title={u.lastLoginAt ? `Son giriş: ${ago(u.lastLoginAt)}` : "Hiç girmedi"}>
                  {ago(u.lastSeenAt)}
                </td>
                <td>{u.openChats}</td>
                <td>{u.waitingChats}</td>
                <td>{u.longestWaitingSince ? <Wait since={u.longestWaitingSince} /> : "—"}</td>
                <td>
                  {u.sentToday} / {u.receivedToday}
                </td>
                <td>{shortDuration(u.avgFirstResponseSec)}</td>
                <td className="actions">
                  {u.lineId && (
                    <button type="button" className="link" onClick={() => seeChats(u)}>
                      Sohbetlerini gör
                    </button>
                  )}
                  <button type="button" className="link" onClick={() => seeOwned(u)}>
                    Sahibi olduğu sohbetler
                  </button>
                  <button type="button" className="link" onClick={() => setEditing(u.id)}>
                    Düzenle
                  </button>
                  {u.id !== me.id && (
                    <>
                      <button type="button" className="link" onClick={() => void reset(u)}>
                        Parola sıfırla
                      </button>
                      {u.suspended ? (
                        <button
                          type="button"
                          className="link"
                          onClick={() => void run(api.enableUser(u.id))}
                        >
                          Yeniden etkinleştir
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="link link--danger"
                          onClick={() => {
                            if (!window.confirm(`${u.name} askıya alınsın mı? Oturumları kapanır.`))
                              return;
                            void run(api.suspendUser(u.id));
                          }}
                        >
                          Askıya al
                        </button>
                      )}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows?.length === 0 && <p className="muted pad">Kullanıcı yok.</p>}
      </section>

      {editing && rows?.some((u) => u.id === editing) && (
        <form
          className="card inlineform"
          key={editing}
          onSubmit={(e) => {
            const input = formValues(e);
            // Kendi rolü seçilemez (alan kapalı); mevcut rol korunur.
            const role =
              input.role === "admin" || input.role === "agent"
                ? input.role
                : (rows.find((x) => x.id === editing)?.role ?? "agent");
            void run(api.updateUser(editing, { name: input.name ?? "", role })).then(() =>
              setEditing(null),
            );
          }}
        >
          {(() => {
            const u = rows.find((x) => x.id === editing)!;
            return (
              <>
                <label>
                  Ad soyad
                  <input name="name" defaultValue={u.name} maxLength={80} required />
                </label>
                <label>
                  Rol
                  <select name="role" defaultValue={u.role} disabled={u.id === me.id}>
                    <option value="agent">Danışman</option>
                    <option value="admin">Yönetici</option>
                  </select>
                </label>
                <button className="btn btn--primary">Kaydet</button>
                <button type="button" className="btn" onClick={() => setEditing(null)}>
                  Vazgeç
                </button>
              </>
            );
          })()}
        </form>
      )}

      <form
        className="card inlineform"
        onSubmit={(e) => {
          const form = e.currentTarget;
          void api.createUser(formValues(e)).then((res) => {
            setNote(res.message ?? "");
            if (res.result === "created") form.reset();
            return reload();
          });
        }}
      >
        <label>
          Ad soyad
          <input name="name" required />
        </label>
        <label>
          E-posta
          <input name="email" type="email" required />
        </label>
        <label>
          Parola
          <input
            name="password"
            type="password"
            minLength={8}
            autoComplete="new-password"
            required
          />
        </label>
        <label>
          Rol
          <select name="role">
            <option value="agent">Danışman</option>
            <option value="admin">Yönetici</option>
          </select>
        </label>
        <button className="btn btn--primary">Ekle</button>
      </form>
      <p role="status">{note}</p>

      <ChangePassword />
    </div>
  );
}
