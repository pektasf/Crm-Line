import { useState, type FormEvent } from "react";

import { api, type Me } from "../../services/api";
import { Field } from "../ui/Field";
import { FormStatus } from "../ui/FormStatus";
import { Mark } from "../ui/Mark";

export const formValues = (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
};

export function Login({ me, onDone }: { me: Me; onDone: () => Promise<void> }) {
  const [note, setNote] = useState("");

  const submit = async (input: Record<string, string>) => {
    try {
      const res = await (me.needsSetup ? api.setup(input) : api.login(input));
      setNote(res.message ?? "");
      if (res.result === "created") await api.login(input);
      await onDone();
    } catch {
      setNote("Panele ulaşılamıyor.");
    }
  };

  return (
    <main className="login">
      <form
        className="card login__card"
        key={me.needsSetup ? "setup" : "login"}
        onSubmit={(e) => void submit(formValues(e))}
      >
        <span className="logo" aria-hidden="true">
          <Mark />
        </span>
        <h1>{me.needsSetup ? "İlk yöneticiyi oluşturun" : "izgi girişi"}</h1>
        {me.needsSetup && (
          <>
            <Field label="Kurulum parolası">
              <input name="panelPassword" type="password" required />
            </Field>
            <Field label="Ad soyad">
              <input name="name" required />
            </Field>
          </>
        )}
        <Field label="E-posta">
          <input name="email" type="email" autoComplete="username" required />
        </Field>
        <Field label="Parola">
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            minLength={8}
            required
          />
        </Field>
        <button className="btn btn--primary btn--block">
          {me.needsSetup ? "Oluştur" : "Giriş yap"}
        </button>
        {/* Sonuç satırı hep yer ayırır: mesaj gelince ortalanmış kart zıplamaz. */}
        <FormStatus error={note} lines={2} />
      </form>
    </main>
  );
}
