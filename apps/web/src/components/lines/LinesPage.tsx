import { useCallback, useEffect, useMemo, useState } from "react";

import { formValues } from "../auth/Login";
import { lineSummaries, waitingChats } from "../../domain/follow";
import { lineTone } from "../../domain/inbox";
import { limitFor, limitTone, ownerLabel, usageText } from "../../domain/lines";
import {
  filterLines,
  LINES_VIEW_PREF_KEY,
  readLinesView,
  type LineStatusFilter,
  type LinesView,
} from "../../domain/shell";
import { usePoll } from "../../state/use-poll";
import { navigate } from "../../lib/use-route";
import {
  api,
  type LineView,
  type SendingLimitsView,
  type StateView,
  type User,
} from "../../services/api";
import { useActivity } from "../../state/use-activity";
import { Badge } from "../ui/Badge";
import { BarRow } from "../ui/BarRow";
import { EmptyState } from "../ui/EmptyState";
import { PageNotices } from "../ui/FormStatus";
import { Icon } from "../ui/Icon";
import { Kpi } from "../ui/Kpi";
import { LineStatus } from "../ui/LineStatus";
import { Skeleton } from "../ui/Skeleton";
import { Wait } from "../ui/Wait";
import { LineGaps } from "./LineGaps";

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
 * tablo/kart). Gönderim çubuğu yalnız `GET /api/sending/limits` ucundan beslenir (ADR-019,
 * kayan 24 saat, yalnız panelden gönderilenler); `sentToday` ile hesaplanmaz.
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
  const [limits, setLimits] = useState<SendingLimitsView | null>(null);
  const [limitsFailed, setLimitsFailed] = useState(false);
  /** Ayrıntı (kopukluk) satırı: aynı anda bir hat açık. */
  const [detailId, setDetailId] = useState<string | null>(null);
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

  const loadLimits = useCallback(
    () =>
      api.sendingLimits().then(
        (next) => {
          setLimits(next);
          setLimitsFailed(false);
        },
        () => setLimitsFailed(true),
      ),
    [],
  );
  useEffect(() => {
    void loadLimits();
  }, [loadLimits]);
  usePoll(() => void loadLimits(), 30_000);

  // Bağlantı sırasında durum ve QR sık yenilenir.
  const pairing = lines.some((l) => l.status === "SCAN_QR_CODE" || l.status === "STARTING");
  usePoll(
    () => {
      setTick((t) => t + 1);
      setQrFailed(new Set());
      void reload();
    },
    5_000,
    pairing,
  );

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
  const owner = (l: LineView) => ownerLabel(l.userId, userName);
  const ownerNode = (l: LineView) => {
    const o = owner(l);
    if (!o.shared && !users && !usersFailed) return <Skeleton width="sm" />;
    return o.shared ? (
      o.name
    ) : (
      <>
        Sahibi:{" "}
        <a className="link" href="#/users">
          {o.name}
        </a>
      </>
    );
  };
  const toggleDetail = (id: string) => setDetailId((cur) => (cur === id ? null : id));
  /** Gönderim çubuğu: uç yüklenene dek iskelet, alınamazsa "—" (boş gibi çizilmez). */
  const usage = (l: LineView) => {
    const u = limitFor(limits, l.id);
    if (u) {
      const tone = limitTone(u.sent, u.limit);
      return (
        <>
          <BarRow
            label="Son 24 sa. panelden gönderim"
            hideLabel={view === "table"}
            sent={u.sent}
            limit={u.limit}
            value={usageText(u.sent, u.limit)}
            tone={tone}
          />
          {tone === "danger" && (
            <Badge tone="danger" icon="alert">
              Sınırda
            </Badge>
          )}
        </>
      );
    }
    if (limitsFailed || limits) return <span title="Gönderim sınırı bilgisi yok">—</span>;
    return (
      <span aria-busy="true">
        <Skeleton width="md" />
        <span className="sr-only">Yükleniyor</span>
      </span>
    );
  };
  const detailButton = (l: LineView) => (
    <button
      type="button"
      className="btn btn--sm"
      aria-expanded={detailId === l.id}
      aria-controls={`gaps-${l.id}`}
      aria-label={`${l.name} ayrıntısı`}
      onClick={() => toggleDetail(l.id)}
    >
      <Icon name="chevron" className={detailId === l.id ? "icon--open" : ""} /> Ayrıntı
    </button>
  );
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
        {detailButton(l)}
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
                  <th title="Kayan 24 saat; yalnız panelden gönderilenler">Son 24 sa. gönderim</th>
                  <th className="num" title="Telefondan gönderilenler dahil">
                    Bugün gön./alın.
                  </th>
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
                        <span className="cell-sub cell-clip">{ownerNode(l)}</span>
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
                      <td className="usagecell">{usage(l)}</td>
                      <td className="num">
                        {day ? `${day.sentToday} / ${day.receivedToday}` : "—"}
                      </td>
                      <td className="act">{actions(l)}</td>
                    </tr>,
                    qrOpen(l) && (
                      <tr key={`${l.id}-qr`} className="qrrow">
                        <td colSpan={6}>{qrPanel(l)}</td>
                      </tr>
                    ),
                    detailId === l.id && (
                      <tr key={`${l.id}-gaps`} className="qrrow">
                        <td colSpan={6}>
                          <LineGaps lineId={l.id} id={`gaps-${l.id}`} />
                        </td>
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
                <h2>{owner(l).shared ? owner(l).name : ownerNode(l)}</h2>
                <div className="linecard__usage">{usage(l)}</div>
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
                    <span title="Telefondan gönderilenler dahil">
                      Bugün {day.sentToday} gön. / {day.receivedToday} alın.
                    </span>
                  </p>
                )}
                {l.status === "SCAN_QR_CODE" && qrPanel(l)}
                {detailId === l.id && <LineGaps lineId={l.id} id={`gaps-${l.id}`} />}
                <div className="linecard__actions">{actions(l)}</div>
              </article>
            );
          })}
        </div>
      )}

      {/* İşlem hatası ve sınır verisi uyarısı: sayfa altına yapışık; tablo/kart satırları kaymaz. */}
      <PageNotices
        alert={
          <>
            {note && (
              <p className="inlinealert">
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
            {limitsFailed && lines.length > 0 && (
              <p className="inlinealert">
                <Icon name="alert" /> Gönderim sınırı bilgisi alınamadı.
                <button type="button" className="link" onClick={() => void loadLimits()}>
                  Yeniden dene
                </button>
              </p>
            )}
          </>
        }
      />
    </div>
  );
}
