import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ago, shortDuration, sortActivity } from "../../domain/activity";
import { lineTone } from "../../domain/inbox";
import {
  filterUsers,
  stubActivity,
  userCounts,
  userSummary,
  type UserFilter,
} from "../../domain/users";
import { viewHash } from "../../lib/route";
import { api, type StateView, type User, type UserActivityView } from "../../services/api";
import { useActivity } from "../../state/use-activity";
import { formValues } from "../auth/Login";
import { Avatar } from "../ui/Avatar";
import { Badge } from "../ui/Badge";
import { EmptyState } from "../ui/EmptyState";
import { Field } from "../ui/Field";
import { PageNotices } from "../ui/FormStatus";
import { Icon } from "../ui/Icon";
import { Kpi } from "../ui/Kpi";
import { LineStatus } from "../ui/LineStatus";
import { Wait } from "../ui/Wait";
import { RowMenu, type RowMenuItem } from "./RowMenu";
import { columnHint, UsersHelp } from "./UsersHelp";
import "./users.css";

const ROLE = { admin: "Yönetici", agent: "Danışman" } as const;

const TABS: readonly [UserFilter, string][] = [
  ["all", "Tümü"],
  ["admin", "Yönetici"],
  ["agent", "Danışman"],
  ["suspended", "Askıda"],
];

type FormState = { kind: "add" } | { kind: "edit"; id: string } | null;

/** Yönetici: kullanıcıları yönetir ve izler (K38, ADR-016; sözleşme §5.2). */
export function UsersPage({
  me,
  state,
  offline = false,
  onShowInbox,
}: {
  me: User;
  state: StateView | null;
  offline?: boolean;
  /** Gelen kutusunu hat ya da sahip süzgeciyle açar (Panel'deki ortak kurucu). */
  onShowInbox: (filter: { lineId?: string; owner?: string }) => void;
}) {
  const { rows, failed, reload } = useActivity(state);
  const [users, setUsers] = useState<User[] | null>(null);
  const [usersFailed, setUsersFailed] = useState(false);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState("");
  const [form, setForm] = useState<FormState>(null);
  const [tab, setTab] = useState<UserFilter>("all");
  const [query, setQuery] = useState("");
  // Geçici parola yalnız bir kez gösterilir; sayfadan ayrılınca kaybolur.
  const [secret, setSecret] = useState<{ name: string; password: string } | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const lines = state?.lines ?? [];

  // Etkinlik alınamazsa tablo bu listeyle çizilir (etkinlik sütunları "—").
  const loadUsers = useCallback(
    () =>
      api.users().then(
        (next) => {
          setUsers(next);
          setUsersFailed(false);
        },
        () => setUsersFailed(true),
      ),
    [],
  );
  useEffect(() => {
    if (failed && !rows) void loadUsers();
  }, [failed, rows, loadUsers]);

  const degraded = !rows && failed && users !== null;
  const people: UserActivityView[] | null = rows ?? (degraded ? users.map(stubActivity) : null);
  const loading = !people && !(failed && usersFailed);
  const sorted = useMemo(() => sortActivity(people ?? []), [people]);
  const counts = userCounts(sorted);
  const summary = userSummary(sorted);
  const visible = filterUsers(sorted, tab, query);
  const longest = sorted
    .filter((u) => u.longestWaitingSince)
    .map((u) => u.longestWaitingSince as string)
    .sort()[0];

  // Form açılınca ilk alana odaklanır.
  useEffect(() => {
    if (form) formRef.current?.querySelector<HTMLElement>("input, select")?.focus();
  }, [form]);

  const closeForm = () => {
    const was = form;
    setForm(null);
    queueMicrotask(() => {
      if (was?.kind === "edit") document.getElementById(`edit-${was.id}`)?.focus();
      else addButton.current?.focus();
    });
  };

  const run = async (action: Promise<{ ok: boolean; message?: string }>) => {
    setProblem("");
    const res = await action.catch(() => null);
    if (!res) setProblem("İşlem yapılamadı.");
    else if (!res.ok) setProblem(res.message ?? "İşlem yapılamadı.");
    else setNote(res.message ?? "");
    await reload();
    return res?.ok === true;
  };

  const seeChats = (u: UserActivityView) => {
    if (!u.lineId) return;
    onShowInbox({ lineId: u.lineId });
  };

  // Zoho'da sahibi olduğu sohbetler (sohbet sahibi görünümü).
  const seeOwned = (u: UserActivityView) => {
    onShowInbox({ owner: u.name });
  };

  const reset = async (u: UserActivityView) => {
    const given = window.prompt(
      `${u.name} için yeni parola (en az 8 karakter).\n\nBoş bırakırsanız geçici parola üretilir ve yalnız bir kez gösterilir. Kişinin tüm oturumları hemen kapanır; yeni parolayla girer.`,
    );
    if (given === null) return;
    setProblem("");
    const res = await api.resetPassword(u.id, given.trim()).catch(() => null);
    if (!res?.ok) setProblem(res?.message ?? "İşlem yapılamadı.");
    else {
      setNote(res.message ?? "");
      setSecret(res.temporaryPassword ? { name: u.name, password: res.temporaryPassword } : null);
    }
    await reload();
  };

  const menuItems = (u: UserActivityView): RowMenuItem[] => {
    const items: RowMenuItem[] = [];
    if (u.lineId) {
      items.push({ key: "chats", label: "Sohbetlerini aç", onSelect: () => seeChats(u) });
    }
    items.push({ key: "owned", label: "Sahip olduğu sohbetler", onSelect: () => seeOwned(u) });
    if (u.id === me.id) return items;
    items.push({
      key: "reset",
      label: "Parola sıfırla",
      disabled: offline,
      onSelect: () => void reset(u),
    });
    items.push(
      u.suspended
        ? {
            key: "toggle",
            label: "Etkinleştir",
            disabled: offline,
            onSelect: () => {
              void run(api.enableUser(u.id)).then(
                (ok) => ok && setNote(`${u.name} etkinleştirildi; yeniden giriş yapabilir.`),
              );
            },
          }
        : {
            key: "toggle",
            label: "Askıya al",
            danger: true,
            disabled: offline,
            onSelect: () => {
              const ok = window.confirm(
                `${u.name} askıya alınsın mı?\n\nOturumları hemen kapanır ve giriş yapamaz. Sohbetleri ve hattı silinmez; hattın WhatsApp bağlantısı açık kalır (Hatlar'dan ayrıca kesin). Etkinleştir ile geri alınır.`,
              );
              if (!ok) return;
              void run(api.suspendUser(u.id)).then(
                (done) => done && setNote(`${u.name} askıya alındı; oturumları kapandı.`),
              );
            },
          },
    );
    return items;
  };

  const editing = form?.kind === "edit" ? sorted.find((u) => u.id === form.id) : undefined;
  const clear = () => {
    setTab("all");
    setQuery("");
  };

  return (
    <div className={offline ? "page page--stale" : "page"}>
      <header className="pagehead">
        <div className="pagehead__text">
          <h1 className="pagehead__title">Kullanıcılar</h1>
          <p className="pagehead__sub">Hesaplar, roller, hatlar ve yanıt bekleyen sohbetler</p>
        </div>
      </header>

      <div className="stats stats--3">
        <Kpi label="Etkin kullanıcı" value={people ? summary.active : "—"} icon="users" />
        <Kpi label="Askıda" value={people ? summary.suspended : "—"} icon="pause" />
        <Kpi
          label="Yanıt bekleyen"
          value={rows ? summary.waiting : "—"}
          icon="clock"
          extra={longest ? <Wait since={longest} compact /> : undefined}
        />
      </div>

      <UsersHelp defaultOpen={people !== null && sorted.length <= 1} />

      <div className="card toolbar">
        <div className="toolbar__tabs" role="group" aria-label="Role ve duruma göre süz">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className="seg__btn"
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
            >
              <span className="seg__label">{label}</span>
              <span className="seg__count">{counts[key]}</span>
            </button>
          ))}
        </div>
        <label className="search toolbar__search">
          <Icon name="search" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ad veya e-posta ara"
            aria-label="Ad veya e-posta ara"
          />
        </label>
        <button
          ref={addButton}
          type="button"
          className="btn btn--primary"
          disabled={offline}
          title={offline ? "Bağlantı yok" : undefined}
          aria-expanded={form?.kind === "add"}
          aria-controls="user-form"
          onClick={() => setForm({ kind: "add" })}
        >
          <Icon name="plus" /> Kullanıcı ekle
        </button>
      </div>

      {form && (editing || form.kind === "add") && (
        <form
          ref={formRef}
          id="user-form"
          className="card inlineform"
          key={form.kind === "edit" ? form.id : "add"}
          aria-label={form.kind === "add" ? "Kullanıcı ekle" : "Kullanıcıyı düzenle"}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              closeForm();
            }
          }}
          onSubmit={(e) => {
            const input = formValues(e);
            if (form.kind === "add") {
              const formEl = e.currentTarget;
              void api
                .createUser(input)
                .then(async (res) => {
                  setProblem("");
                  if (res.result === "created") {
                    setNote(res.message ?? "");
                    formEl.reset();
                    await reload();
                    closeForm();
                  } else setProblem(res.message ?? "Kullanıcı eklenemedi.");
                })
                .catch(() => setProblem("Kullanıcı eklenemedi."));
              return;
            }
            // Kendi rolü seçilemez (alan kapalı); mevcut rol korunur.
            const role =
              input.role === "admin" || input.role === "agent"
                ? input.role
                : (editing?.role ?? "agent");
            void run(api.updateUser(form.id, { name: input.name ?? "", role })).then((ok) => {
              if (ok) closeForm();
            });
          }}
        >
          <div className="inlineform__head">
            <h2>{form.kind === "add" ? "Kullanıcı ekle" : "Kullanıcıyı düzenle"}</h2>
            <p>
              {form.kind === "add"
                ? "Parolayı siz belirlersiniz; kullanıcıya güvenli yoldan iletin. Hat, ekledikten sonra Hatlar sayfasından açılır."
                : (editing?.email ?? "")}
            </p>
          </div>
          {form.kind === "add" ? (
            <div className="formgrid">
              <Field label="Ad soyad" error="Ad soyad gerekli.">
                <input name="name" required />
              </Field>
              <Field label="E-posta" error="Geçerli bir e-posta yazın.">
                <input name="email" type="email" required />
              </Field>
              <Field label="Parola" hint="En az 8 karakter." error="En az 8 karakter olmalı.">
                <input
                  name="password"
                  type="password"
                  minLength={8}
                  autoComplete="new-password"
                  required
                />
              </Field>
              <Field label="Rol">
                <select name="role">
                  <option value="agent">Danışman</option>
                  <option value="admin">Yönetici</option>
                </select>
              </Field>
            </div>
          ) : (
            editing && (
              <div className="formgrid">
                <Field label="Ad soyad" error="Ad soyad gerekli.">
                  <input name="name" defaultValue={editing.name} maxLength={80} required />
                </Field>
                <Field
                  label="Rol"
                  hint={editing.id === me.id ? "Kendi rolünüzü değiştiremezsiniz." : undefined}
                >
                  <select name="role" defaultValue={editing.role} disabled={editing.id === me.id}>
                    <option value="agent">Danışman</option>
                    <option value="admin">Yönetici</option>
                  </select>
                </Field>
              </div>
            )
          )}
          <div className="formactions">
            <button type="button" className="btn btn--ghost" onClick={closeForm}>
              Vazgeç
            </button>
            <button className="btn btn--primary">{form.kind === "add" ? "Ekle" : "Kaydet"}</button>
          </div>
        </form>
      )}

      <section className="card tablecard" aria-labelledby="users-title" aria-busy={loading}>
        <header className="cardhead">
          <div>
            <h2 id="users-title">Kullanıcılar</h2>
            <p>En uzun bekleyen önde</p>
          </div>
          {degraded && (
            <Badge tone="warn" icon="alert">
              Etkinlik alınamadı
            </Badge>
          )}
        </header>
        {loading ? (
          <div className="pageskel__table" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="pageskel__row">
                <span className="skel skel--field" />
                <span className="skel skel--field" />
                <span className="skel skel--field" />
              </div>
            ))}
          </div>
        ) : !people ? (
          <EmptyState
            compact
            alert
            icon="alert"
            title="Kullanıcı listesi alınamadı"
            description="Kullanıcı bilgisi sunucudan okunamadı."
          >
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => {
                void reload();
                void loadUsers();
              }}
            >
              <Icon name="refresh" /> Yeniden dene
            </button>
          </EmptyState>
        ) : sorted.length === 0 ? (
          <EmptyState
            compact
            icon="users"
            title="Henüz kullanıcı yok"
            description="Kullanıcı ekleyip danışmanlara hesap açın; sonra Hatlar sayfasından her birine hat açın."
          >
            <button
              type="button"
              className="btn"
              disabled={offline}
              onClick={() => setForm({ kind: "add" })}
            >
              <Icon name="plus" /> Kullanıcı ekle
            </button>
          </EmptyState>
        ) : visible.length === 0 ? (
          <EmptyState
            compact
            icon="filter"
            title="Bu süzgeçle kullanıcı yok"
            description="Rol ya da durum süzgecini ya da aramayı değiştirin."
          >
            <button type="button" className="btn" onClick={clear}>
              Süzgeci temizle
            </button>
          </EmptyState>
        ) : (
          <div className="tablecard__scroll">
            <table className="datatable">
              <thead>
                <tr>
                  <th title={columnHint("Kişi")}>Kişi</th>
                  <th title={columnHint("Rol")}>Rol</th>
                  <th title={columnHint("Durum")}>Durum</th>
                  <th title={columnHint("Hattı")}>Hattı</th>
                  <th title={columnHint("Son giriş / Son görülme")}>Son giriş / Son görülme</th>
                  <th className="num" title={columnHint("Açık / Bekleyen")}>
                    Açık / Bekleyen
                  </th>
                  <th title={columnHint("En uzun bekleme")}>En uzun bekleme</th>
                  <th className="num" title={columnHint("İlk yanıt (7 g)")}>
                    İlk yanıt (7 g)
                  </th>
                  <th className="act">
                    <span className="sr-only">Eylem</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((u) => {
                  const line = u.lineId ? lines.find((l) => l.id === u.lineId) : undefined;
                  return (
                    <tr key={u.id} className={u.suspended ? "row--off" : undefined}>
                      <td>
                        <span className="person">
                          <Avatar name={u.name} size="sm" />
                          <span>
                            <span className="cell-clip">{u.name}</span>
                            <span className="cell-sub cell-clip">{u.email}</span>
                          </span>
                        </span>
                      </td>
                      <td>
                        <Badge tone="neutral" icon={u.role === "admin" ? "shield" : "users"}>
                          {ROLE[u.role]}
                        </Badge>
                      </td>
                      <td>
                        {u.suspended ? (
                          <Badge tone="neutral" icon="pause">
                            Askıda
                          </Badge>
                        ) : (
                          <Badge tone="ok" icon="check">
                            Etkin
                          </Badge>
                        )}
                      </td>
                      <td>
                        {degraded || !u.lineId ? (
                          "—"
                        ) : (
                          <span className="linecell">
                            <a
                              className={`linepill linepill--btn line-tone-${lineTone(lines, u.lineId)}`}
                              href={viewHash("lines")}
                              title="Hatlar sayfasında göster"
                            >
                              <span className="linepill__name">{line?.name ?? "Hat"}</span>
                            </a>
                            {u.lineStatus && <LineStatus status={u.lineStatus} />}
                          </span>
                        )}
                      </td>
                      <td>
                        {degraded ? (
                          "—"
                        ) : (
                          <>
                            {ago(u.lastLoginAt)}
                            <span className="cell-sub">Görülme: {ago(u.lastSeenAt)}</span>
                          </>
                        )}
                      </td>
                      <td className="num">
                        {degraded ? "—" : `${u.openChats} / ${u.waitingChats}`}
                      </td>
                      <td>
                        {!degraded && u.longestWaitingSince ? (
                          <Wait since={u.longestWaitingSince} />
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="num">
                        {degraded ? "—" : shortDuration(u.avgFirstResponseSec)}
                      </td>
                      <td className="act">
                        <span className="rowactions">
                          <button
                            type="button"
                            id={`edit-${u.id}`}
                            className="btn btn--sm"
                            disabled={offline}
                            title={offline ? "Bağlantı yok" : undefined}
                            aria-label={`${u.name} kullanıcısını düzenle`}
                            aria-expanded={form?.kind === "edit" && form.id === u.id}
                            aria-controls="user-form"
                            onClick={() => setForm({ kind: "edit", id: u.id })}
                          >
                            Düzenle
                          </button>
                          <RowMenu
                            id={`menu-${u.id}`}
                            label={`${u.name} için diğer eylemler`}
                            items={menuItems(u)}
                          />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* İşlem sonucu ve tek seferlik parola: sayfa altına yapışık, tablo satırları kaymaz. */}
      <PageNotices
        alert={
          <>
            {secret && (
              <div className="card secret">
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
            {problem && (
              <p className="inlinealert">
                <Icon name="alert" /> {problem}
                <button
                  type="button"
                  className="iconbtn"
                  aria-label="Uyarıyı kapat"
                  onClick={() => setProblem("")}
                >
                  <Icon name="close" />
                </button>
              </p>
            )}
          </>
        }
        status={
          note && (
            <p className="inlinealert inlinealert--ok">
              <Icon name="check" /> {note}
              <button
                type="button"
                className="iconbtn"
                aria-label="Bildirimi kapat"
                onClick={() => setNote("")}
              >
                <Icon name="close" />
              </button>
            </p>
          )
        }
      />
    </div>
  );
}
