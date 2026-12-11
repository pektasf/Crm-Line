import { useState, type FormEvent } from "react";

import { api, type Me } from "../../services/api";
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
            <label>
              Kurulum parolası
              <input name="panelPassword" type="password" required />
            </label>
            <label>
              Ad soyad
              <input name="name" required />
            </label>
          </>
        )}
        <label>
          E-posta
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label>
          Parola
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            minLength={8}
            required
          />
        </label>
        <button className="btn btn--primary">{me.needsSetup ? "Oluştur" : "Giriş yap"}</button>
        <p className="alert" role="alert">
          {note}
        </p>
      </form>
    </main>
  );
}
