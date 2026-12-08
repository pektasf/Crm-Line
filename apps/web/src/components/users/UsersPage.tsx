import { useCallback, useEffect, useState } from "react";

import { formValues } from "../auth/Login";
import { api, type User } from "../../services/api";
import { Avatar } from "../ui/Avatar";

export function UsersPage({ me }: { me: User }) {
  const [users, setUsers] = useState<User[]>([]);
  const [note, setNote] = useState("");
  const load = useCallback(() => api.users().then(setUsers, () => setNote("Liste alınamadı.")), []);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="page">
      <header className="page__head">
        <h1>Kullanıcılar</h1>
        <p className="muted">Yönetici her sohbeti izler; danışman yalnız kendi hattını görür.</p>
      </header>

      <section className="card tablecard">
        <table>
          <thead>
            <tr>
              <th>Kişi</th>
              <th>E-posta</th>
              <th>Rol</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>
                  <span className="person">
                    <Avatar name={u.name} size="sm" /> {u.name}
                  </span>
                </td>
                <td>{u.email}</td>
                <td>{u.role === "admin" ? "Yönetici" : "Danışman"}</td>
                <td>
                  {u.id !== me.id && (
                    <button
                      type="button"
                      className="link link--danger"
                      onClick={() => {
                        if (!window.confirm(`${u.name} devre dışı bırakılsın mı?`)) return;
                        void api.disableUser(u.id).then(load);
                      }}
                    >
                      Devre dışı bırak
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <form
        className="card inlineform"
        onSubmit={(e) => {
          const form = e.currentTarget;
          void api.createUser(formValues(e)).then((res) => {
            setNote(res.message ?? "");
            if (res.result === "created") form.reset();
            return load();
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
    </div>
  );
}
