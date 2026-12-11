import { useCallback, useEffect, useMemo, useState } from "react";

import { formValues } from "../auth/Login";
import { ago } from "../../domain/activity";
import { lineSummaries, waitingChats } from "../../domain/follow";
import { lineTone } from "../../domain/inbox";
import {
  filterLines,
  LINES_VIEW_PREF_KEY,
  readLinesView,
  type LineStatusFilter,
  type LinesView,
} from "../../domain/shell";
import { navigate } from "../../lib/use-route";
import { api, type LineView, type StateView, type User } from "../../services/api";
import { useActivity } from "../../state/use-activity";
import { EmptyState } from "../ui/EmptyState";
import { Icon } from "../ui/Icon";
import { Kpi } from "../ui/Kpi";
import { LineStatus } from "../ui/LineStatus";
import { Wait } from "../ui/Wait";
import { ZohoCard } from "../zoho/ZohoCard";

const ACTIVE = ["WORKING", "STARTING", "SCAN_QR_CODE"];

function storedView(): LinesView {
  try {
    return readLinesView(localStorage.getItem(LINES_VIEW_PREF_KEY));
  } catch {
    return "table";
  }
}

const NARROW = "(max-width: 760px)";

/** Dar ekranda tablo yerine kart görünümü zorunlu (aşama 1 §8). */
function useNarrow() {
  const [narrow, setNarrow] = useState(() => window.matchMedia(NARROW).matches);
  useEffect(() => {
    const media = window.matchMedia(NARROW);
    const onChange = () => setNarrow(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return narrow;
}

const STATUS_TABS: readonly [LineStatusFilter, string][] = [
  ["all", "Tümü"],
  ["ok", "Bağlı"],
  ["attention", "Dikkat"],
];

/**
 * Yönetici: danışman başına hat açar, QR okutur, bağlantıyı keser (aşama 2: KPI + araç çubuğu +
 * tablo/kart). Günlük gönderim çubuğu dilim 4a ucuna bağlıdır; uç yokken sütun yoktur.
 */
export function LinesPage({
  state,
  reload,
  offline = false,
}: {
  state: StateView;
  reload: () => Promise<void>;
  offline?: boolean;
}) {
  const [users, setUsers] = useState<User[] | null>(null);
  const [usersFailed, setUsersFailed] = useState(false);
  const [note, setNote] = useState("");
  const [tick, setTick] = useState(0);
  const [chosen, setChosen] = useState(storedView);
  const narrow = useNarrow();
  const view: LinesView = narrow ? "cards" : chosen;
  const [status, setStatus] = useState<LineStatusFilter>("all");
  const [query, setQuery] = useState("");
  /** Kullanıcının kapattığı QR satırları (QR bekleyen hat kendiliğinden açık gelir). */
  const [hiddenQr, setHiddenQr] = useState<ReadonlySet<string>>(new Set());
  const [qrFailed, setQrFailed] = useState<ReadonlySet<string>>(new Set());
  const { lines } = state;
  const { rows: activity } = useActivity(state);
  const waiting = waitingChats(state.chats);
  const summaries = useMemo(() => lineSummaries(lines, state.chats), [lines, state.chats]);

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
    void loadUsers();
  }, [loadUsers]);

  // Bağlantı sırasında durum ve QR sık yenilenir.
  const pairing = lines.some((l) => l.status === "SCAN_QR_CODE" || l.status === "STARTING");
  useEffect(() => {
    if (!pairing) return;
    const timer = setInterval(() => {
      setTick((t) => t + 1);
      setQrFailed(new Set());
      void reload();
    }, 5_000);
    return () => clearInterval(timer);
  }, [pairing, reload]);

  const setView = (next: LinesView) => {
    setChosen(next);
    try {
      localStorage.setItem(LINES_VIEW_PREF_KEY, next);
    } catch {
      // Depolama kapalıysa tercih yalnız bu oturumda geçerlidir.
    }
  };

  const act = async (task: Promise<{ ok: boolean }>) => {
    setNote("");
    const res = await task.catch(() => null);
    if (!res?.ok) setNote("İşlem yapılamadı.");
    await reload();
  };
  const userName = (id: string | null) => users?.find((u) => u.id === id)?.name ?? "";
  const free = (users ?? []).filter((u) => !lines.some((l) => l.userId === u.id));
  const online = lines.filter((l) => l.status === "WORKING").length;
  const visible = filterLines(lines, status, query, userName);
  const counts = {
    all: lines.length,
    ok: online,
    attention: lines.length - online,
  } satisfies Record<LineStatusFilter, number>;
  const watch = (id: string) => {
    sessionStorage.setItem("izgi-hat", id);
    navigate("#/inbox");
  };
  const toggleConnection = (l: LineView) => {
    if (!ACTIVE.includes(l.status)) return void act(api.connectLine(l.id));
    if (window.confirm(`${l.name} bağlantısı kesilsin mi?`)) void act(api.disconnectLine(l.id));
  };
  const qrOpen = (l: LineView) => l.status === "SCAN_QR_CODE" && !hiddenQr.has(l.id);
  const toggleQr = (id: string) =>
    setHiddenQr((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const failQr = (id: string) => setQrFailed((prev) => new Set(prev).add(id));
  const today = (id: string) => activity?.find((u) => u.lineId === id) ?? null;

  const actions = (l: LineView) => {
    const active = ACTIVE.includes(l.status);
    return (
      <>
        <button
          type="button"
          className="btn btn--sm"
          onClick={() => watch(l.id)}
          aria-label={`${l.name} sohbetlerini izle`}
        >
          <Icon name="inbox" /> İzle
        </button>
        {l.status === "SCAN_QR_CODE" && view === "table" && (
          <button
            type="button"
            className="btn btn--sm"
            aria-expanded={qrOpen(l)}
            aria-controls={`qr-${l.id}`}
            onClick={() => toggleQr(l.id)}
          >
            <Icon name="qr" /> QR
          </button>
        )}
        <button
          type="button"
          className={active ? "btn btn--sm btn--danger" : "btn btn--sm btn--primary"}
          disabled={offline}
          title={offline ? "Bağlantı yok" : undefined}
          onClick={() => toggleConnection(l)}
        >
          <Icon name={active ? "close" : "qr"} />
          {active ? "Kes" : "Bağla"}
        </button>
      </>
    );
  };

  const qrPanel = (l: LineView) => (
    <div className="qrpanel" id={`qr-${l.id}`}>
      <div className="qrpanel__code">
        {qrFailed.has(l.id) ? (
          <div className="qrpanel__fail" role="alert">
            <Icon name="alert" />
            <span>QR alınamadı</span>
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => void act(api.connectLine(l.id))}
            >
              <Icon name="refresh" /> Yeniden dene
            </button>
          </div>
        ) : (
          <img
            src={`/api/lines/${l.id}/qr?t=${tick}`}
            alt="WhatsApp bağlantı QR kodu"
            onError={() => failQr(l.id)}
          />
        )}
      </div>
      <ol className="qrpanel__steps">
        <li>Telefonda WhatsApp'ı açın.</li>
        <li>Bağlı cihazlar → Cihaz bağla.</li>
        <li>Bu kodu okutun. Kod birkaç saniyede bir yenilenir.</li>
      </ol>
    </div>
  );

  const longest = waiting[0]?.waitingSince ?? null;

  return (
    <div className={offline ? "page page--stale" : "page"}>
      <h1 className="sr-only">WhatsApp hatları</h1>

      <div className="stats stats--3">
        <Kpi
          label="Bağlı hat"
          value={online}
          suffix={`/ ${lines.length}`}
          icon="phone"
          tone={online < lines.length ? "warn" : "neutral"}
        />
        <Kpi
          label="Yanıt bekleyen"
          value={waiting.length}
          icon="clock"
          extra={longest ? <Wait since={longest} compact /> : undefined}
        />
        <form
          className="card kpi kpi--form"
          aria-labelledby="newline-title"
          onSubmit={(e) => {
            const { userId } = formValues(e);
            if (userId) void act(api.createLine(userId));
          }}
        >
          <div className="kpi__text">
            <span className="kpi__label" id="newline-title">
              Yeni hat aç
            </span>
            {usersFailed ? (
              <span className="kpi__note kpi__note--warn">
                Kullanıcı listesi alınamadı.{" "}
                <button type="button" className="link" onClick={() => void loadUsers()}>
                  Yeniden dene
                </button>
              </span>
            ) : users && free.length === 0 ? (
              <span className="kpi__note">
                Tüm kullanıcıların hattı var. <a href="#/users">Kullanıcılar</a>
              </span>
            ) : (
              <span className="kpi__row">
                <select
                  name="userId"
                  id="newline-user"
                  aria-label="Hattı olmayan kullanıcı"
                  disabled={!users || offline}
                >
                  {free.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
                <button className="btn btn--primary" disabled={!users || offline}>
                  <Icon name="plus" /> Hat aç
                </button>
              </span>
            )}
          </div>
        </form>
      </div>

      <div className="card toolbar">
        <div className="toolbar__tabs" role="group" aria-label="Duruma göre süz">
          {STATUS_TABS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className="seg__btn"
              aria-pressed={status === key}
              onClick={() => setStatus(key)}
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
            placeholder="Hat veya kullanıcı ara"
            aria-label="Hat veya kullanıcı ara"
          />
        </label>
        <div className="segmented toolbar__view" role="group" aria-label="Görünüm">
          {(
            [
              ["table", "list", "Tablo"],
              ["cards", "grid", "Kart"],
            ] as const
          ).map(([key, icon, label]) => (
            <button
              key={key}
              type="button"
              className="segmented__btn"
              aria-pressed={view === key}
              title={label}
              onClick={() => setView(key)}
            >
              <Icon name={icon} />
              <span className="sr-only">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {note && (
        <p className="inlinealert" role="alert">
          <Icon name="alert" /> {note}
          <button
            type="button"
            className="iconbtn"
            aria-label="Uyarıyı kapat"
            onClick={() => setNote("")}
          >
            <Icon name="close" />
          </button>
        </p>
      )}

      {lines.length === 0 ? (
        <section className="card tablecard">
          <EmptyState
            compact
            icon="phone"
            title="Henüz hat yok"
            description="Her danışmana bir hat açılır; bağlantı QR ile kurulur."
          >
            <button
              type="button"
              className="btn"
              onClick={() => document.getElementById("newline-user")?.focus()}
            >
              <Icon name="plus" /> Hat aç
            </button>
          </EmptyState>
        </section>
      ) : visible.length === 0 ? (
        <section className="card tablecard">
          <EmptyState
            compact
            icon="filter"
            title="Bu süzgeçle hat yok"
            description="Durum süzgecini ya da aramayı değiştirin."
          >
            <button
              type="button"
              className="btn"
              onClick={() => {
                setStatus("all");
                setQuery("");
              }}
            >
              Süzgeci temizle
            </button>
          </EmptyState>
        </section>
      ) : view === "table" ? (
        <section className="card tablecard" aria-label="Hatlar tablosu">
          <div className="tablecard__scroll">
            <table className="datatable">
              <thead>
                <tr>
                  <th>Hat</th>
                  <th>Durum</th>
                  <th className="num">Bekleyen</th>
                  <th className="num">Bugün gön./alın.</th>
                  <th>Son görülme</th>
                  <th className="act">
                    <span className="sr-only">Eylemler</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((l) => {
                  const sum = summaries.find((s) => s.id === l.id);
                  const day = today(l.id);
                  return [
                    <tr key={l.id}>
                      <td>
                        <span className={`linepill line-tone-${lineTone(lines, l.id)}`}>
                          <span className="linepill__name">{l.name}</span>
                        </span>
                        <span className="cell-sub cell-clip">
                          {userName(l.userId) || "Kullanıcı yok"}
                        </span>
                      </td>
                      <td>
                        <LineStatus status={l.status} />
                      </td>
                      <td className="num">
                        <span className="numwait">
                          {sum?.waiting ?? 0}
                          {sum?.since && <Wait since={sum.since} compact />}
                        </span>
                      </td>
                      <td className="num">
                        {day ? `${day.sentToday} / ${day.receivedToday}` : "—"}
                      </td>
                      <td>{day ? ago(day.lastSeenAt) : "—"}</td>
                      <td className="act">{actions(l)}</td>
                    </tr>,
                    qrOpen(l) && (
                      <tr key={`${l.id}-qr`} className="qrrow">
                        <td colSpan={6}>{qrPanel(l)}</td>
                      </tr>
                    ),
                  ];
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <div className="linegrid">
          {visible.map((l) => {
            const sum = summaries.find((s) => s.id === l.id);
            const day = today(l.id);
            return (
              <article key={l.id} className="card linecard">
                <header>
                  <span className={`linepill line-tone-${lineTone(lines, l.id)}`}>
                    <span className="linepill__name">{l.name}</span>
                  </span>
                  <LineStatus status={l.status} />
                </header>
                <h2>{userName(l.userId) || "Kullanıcı yok"}</h2>
                <p className="linecard__meta">
                  {sum && sum.waiting > 0 ? (
                    <>
                      {sum.waiting} bekleyen {sum.since && <Wait since={sum.since} compact />}
                    </>
                  ) : (
                    "Bekleyen sohbet yok"
                  )}
                </p>
                {day && (
                  <p className="linecard__meta">
                    Bugün {day.sentToday} gön. / {day.receivedToday} alın. · {ago(day.lastSeenAt)}
                  </p>
                )}
                {l.status === "SCAN_QR_CODE" && qrPanel(l)}
                <div className="linecard__actions">{actions(l)}</div>
              </article>
            );
          })}
        </div>
      )}

      <section className="lines-integration" aria-label="Entegrasyon">
        <ZohoCard />
      </section>
    </div>
  );
}
