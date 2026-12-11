import { useState } from "react";

import { api } from "../../services/api";
import { formValues } from "../auth/Login";

/** Kullanıcı kendi parolasını değiştirir; başarıda oturum kapanır ve giriş ekranına dönülür. */
export function ChangePassword({ bare = false }: { bare?: boolean }) {
  const [note, setNote] = useState("");
  return (
    <details className={bare ? "pwchange pwchange--bare" : "card pwchange"}>
      <summary>Parolamı değiştir</summary>
      <form
        className="inlineform"
        onSubmit={(e) => {
          const { current = "", next = "" } = formValues(e);
          void api.changePassword(current, next).then((res) => {
            setNote(res.message ?? "");
            if (res.result === "ok") window.location.reload();
          });
        }}
      >
        <label>
          Mevcut parola
          <input name="current" type="password" autoComplete="current-password" required />
        </label>
        <label>
          Yeni parola
          <input name="next" type="password" minLength={8} autoComplete="new-password" required />
        </label>
        <button className="btn btn--primary">Değiştir</button>
      </form>
      <p role="status">{note}</p>
    </details>
  );
}
