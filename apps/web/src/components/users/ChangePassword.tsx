import { useState } from "react";

import { api } from "../../services/api";
import { formValues } from "../auth/Login";
import { Field } from "../ui/Field";
import { FormStatus } from "../ui/FormStatus";
import { Icon } from "../ui/Icon";

/** Kullanıcı kendi parolasını değiştirir; başarıda oturum kapanır ve giriş ekranına dönülür. */
export function ChangePassword({ bare = false }: { bare?: boolean }) {
  const [note, setNote] = useState("");
  return (
    <details className={bare ? "pwchange pwchange--bare disclosure" : "card pwchange disclosure"}>
      <summary>
        <span className="pwchange__summary">
          Parolamı değiştir
          <small>Değiştirince oturum kapanır, yeni parolayla girersiniz.</small>
        </span>
        <Icon name="chevron" />
      </summary>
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
        <div className="formgrid">
          <Field label="Mevcut parola" error="Mevcut parola gerekli.">
            <input name="current" type="password" autoComplete="current-password" required />
          </Field>
          <Field label="Yeni parola" hint="En az 8 karakter." error="En az 8 karakter olmalı.">
            <input name="next" type="password" minLength={8} autoComplete="new-password" required />
          </Field>
        </div>
        <div className="formactions">
          <FormStatus note={note} lines={2} className="formactions__start" />
          <button className="btn btn--primary">Parolayı değiştir</button>
        </div>
      </form>
    </details>
  );
}
