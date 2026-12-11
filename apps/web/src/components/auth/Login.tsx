import { useState, type FormEvent } from "react";

import { api, type Me } from "../../services/api";
import { Field } from "../ui/Field";
import { FormStatus } from "../ui/FormStatus";
import { Icon } from "../ui/Icon";
import { Mark } from "../ui/Mark";

/** Giriş sayfası sol paneli: yalnız ürünün gerçekte yaptığı işler (sahte özellik yok). */
const POINTS = [
  "Hatlarınızın durumu ve bekleyen yanıtlar tek bakışta",
  "Bekleyen yanıtlar süresine göre uyarılır (15 ve 60 dakika)",
  "Sohbetler Zoho CRM Lead kayıtlarıyla eşleşir",
];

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
      <aside className="login__brand">
        <div className="login__product">
          <span className="logo" aria-hidden="true">
            <Mark />
          </span>
          <span className="login__name">izgi</span>
        </div>
        <p className="login__headline">Tüm WhatsApp hatlarınız, tek ekranda.</p>
        <p className="login__lead">
          Hasta yazışmaları hat sahibine göre ayrılır; yönetici hatları ve kullanıcıları buradan
          yönetir.
        </p>
        <ul className="login__points">
          {POINTS.map((point) => (
            <li key={point}>
              <Icon name="check" />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      </aside>
      <section className="login__panel">
        <form
          className="login__form"
          key={me.needsSetup ? "setup" : "login"}
          onSubmit={(e) => void submit(formValues(e))}
        >
          <h1>{me.needsSetup ? "İlk yöneticiyi oluşturun" : "Oturum açın"}</h1>
          <p className="login__sub">
            {me.needsSetup
              ? "Kurulum parolası ile ilk yönetici hesabı oluşturulur."
              : "Kurumsal e-posta adresinizle devam edin."}
          </p>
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
            <input
              name="email"
              type="email"
              autoComplete="username"
              placeholder="ad.soyad@sirket.com"
              required
            />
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
          {/* Sonuç satırı hep yer ayırır: mesaj gelince form zıplamaz. */}
          <FormStatus error={note} lines={2} />
          {!me.needsSetup && (
            <p className="login__help">Parolanızı unuttuysanız yöneticinize başvurun.</p>
          )}
        </form>
      </section>
    </main>
  );
}
