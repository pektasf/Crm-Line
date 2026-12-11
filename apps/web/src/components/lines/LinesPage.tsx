import { useCallback, useEffect, useMemo, useState } from "react";

import { formValues } from "../auth/Login";
import { lineSummaries, waitingChats } from "../../domain/follow";
import { lineTone } from "../../domain/inbox";
import {
  archiveFailure,
  archiveOutcome,
  limitFor,
  limitTone,
  lineRemovable,
  MAIN_LINE_REASON,
  NEW_LINE_BLOCK_TEXT,
  newLineBlock,
  ownerLabel,
  usageText,
} from "../../domain/lines";
import {
  filterLines,
  LINES_VIEW_PREF_KEY,
  readLinesView,
  type LineStatusFilter,
  type LinesView,
} from "../../domain/shell";
import { usePoll } from "../../state/use-poll";
import { NEW_LINE_SECTION, linesSection, viewHash } from "../../lib/route";
import { replaceHash } from "../../lib/use-route";
import {
  api,
  type ArchivedLineView,
  type LineView,
  type SendingLimitsView,
  type StateView,
  type User,
} from "../../services/api";
import { useActivity } from "../../state/use-activity";
import { Badge } from "../ui/Badge";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { BarRow } from "../ui/BarRow";
import { EmptyState } from "../ui/EmptyState";
import { PageNotices } from "../ui/FormStatus";
import { Icon } from "../ui/Icon";
import { Kpi } from "../ui/Kpi";
import { LineStatus } from "../ui/LineStatus";
import { Skeleton } from "../ui/Skeleton";
import { Wait } from "../ui/Wait";
import { ArchivedLines } from "./ArchivedLines";
import { LineGaps } from "./LineGaps";
import { LinesHelp } from "./LinesHelp";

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
  onWatchLine,
}: {
  state: StateView;
  reload: () => Promise<void>;
  offline?: boolean;
  /** Gelen kutusunu bu hatta süzer (Panel'deki ortak kurucu; sohbet açılmaz). */
  onWatchLine: (id: string) => void;
}) {
  const [users, setUsers] = useState<User[] | null>(null);
  const [usersFailed, setUsersFailed] = useState(false);
  /** İşlem hatası (alert) ve başarı bildirimi (status): sayfa altında yapışık, kaymasız. */
  const [problem, setProblem] = useState("");
  const [note, setNote] = useState("");
  const [archived, setArchived] = useState<ArchivedLineView[] | null>(null);
  const [archivedFailed, setArchivedFailed] = useState(false);
  /** Kaldırma onayı açık hat; busy: istek sürüyor; error: pencere içindeki hata. */
  const [removing, setRemoving] = useState<{
    line: LineView;
    busy: boolean;
    error: string | null;
  } | null>(null);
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

  const loadArchived = useCallback(
    () =>
      api.archivedLines().then(
        (next) => {
          setArchived(next);
          setArchivedFailed(false);
        },
        () => setArchivedFailed(true),
      ),
    [],
  );
  useEffect(() => {
    void loadArchived();
  }, [loadArchived]);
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

  /** Her eylem sonucu açıkça yazılır: başarı status, hata alert bölgesinde (PageNotices). */
  const act = async (task: Promise<{ ok: boolean }>, done: string, failed: string) => {
    setProblem("");
    setNote("");
    const res = await task.catch(() => null);
    if (res?.ok) setNote(done);
    else setProblem(failed);
    await reload();
    return res?.ok === true;
  };
  const connect = (l: LineView) =>
    act(
      api.connectLine(l.id),
      `${l.name}: bağlantı başlatıldı. QR görününce telefonda WhatsApp → Bağlı cihazlar → Cihaz bağla ile okutun.`,
      `${l.name}: bağlantı başlatılamadı. WhatsApp sunucusu (WAHA) çalışıyor mu denetleyip yeniden deneyin.`,
    );
  const remove = async () => {
    if (!removing) return;
    const { line } = removing;
    setRemoving({ line, busy: true, error: null });
    const res = await api.archiveLine(line.id).catch(() => ({ ok: false as const }));
    if (!res.ok) {
      const code = "code" in res ? res.code : undefined;
      setRemoving({ line, busy: false, error: archiveFailure(code) });
      if (code === "not_found") await reload();
      return;
    }
    const outcome = archiveOutcome(line.name, res);
    setRemoving(null);
    setProblem(outcome.needsAction ? outcome.text : "");
    setNote(outcome.needsAction ? "" : outcome.text);
    if (detailId === line.id) setDetailId(null);
    await Promise.all([reload(), loadArchived()]);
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
  const { free, block } = newLineBlock({ users, usersFailed, lines, offline });
  const newLineReady = block !== "loading";
  // `#/lines/yeni` (üst çubuk "Yeni hat bağla (QR)"): kullanıcı listesi gelince "Hat aç" alanına
  // bir kez odaklanır, sonra alt yol temizlenir (düğmeye yeniden basılınca yine çalışır). Alan
  // kapalıysa (sınır, kullanıcı yok, çevrimdışı) odak alınamaz; kart ve neden metni görünür olur.
  useEffect(() => {
    if (!newLineReady) return;
    const run = () => {
      if (linesSection(window.location.hash) !== NEW_LINE_SECTION) return;
      replaceHash(viewHash("lines"));
      const field = document.getElementById("newline-user");
      if (field instanceof HTMLSelectElement && !field.disabled) field.focus();
      else document.getElementById("newline-note")?.scrollIntoView({ block: "nearest" });
    };
    run();
    window.addEventListener("hashchange", run);
    return () => window.removeEventListener("hashchange", run);
  }, [newLineReady]);
  const online = lines.filter((l) => l.status === "WORKING").length;
  const visible = filterLines(lines, status, query, userName);
  const counts = {
    all: lines.length,
    ok: online,
    attention: lines.length - online,
  } satisfies Record<LineStatusFilter, number>;
  const watch = onWatchLine;
  const toggleConnection = (l: LineView) => {
    if (!ACTIVE.includes(l.status)) return void connect(l);
    const ok = window.confirm(
      `${l.name} bağlantısı kesilsin mi?\n\nWhatsApp oturumu kapanır, yeni mesaj gelmez. Hat ve sohbetler listede kalır; yeniden bağlamak için Bağla deyip QR okutursunuz. Hattı tamamen çıkarmak için Kaldır'ı kullanın.`,
    );
    if (ok) {
      void act(
        api.disconnectLine(l.id),
        `${l.name}: bağlantı kesildi. Hat listede kalır; yeniden bağlamak için Bağla.`,
        `${l.name}: bağlantı kesilemedi. Yeniden deneyin.`,
      );
    }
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

  const removeButton = (l: LineView) =>
    lineRemovable(l) ? (
      <button
        type="button"
        className="btn btn--sm btn--danger"
        disabled={offline}
        title={offline ? "Bağlantı yok" : "Hattı listeden çıkarır; sohbetler silinmez"}
        aria-label={`${l.name} hattını kaldır`}
        onClick={() => setRemoving({ line: l, busy: false, error: null })}
      >
        Kaldır
      </button>
    ) : (
      <button type="button" className="btn btn--sm" disabled title={MAIN_LINE_REASON}>
        Kaldır<span className="sr-only"> ({MAIN_LINE_REASON})</span>
      </button>
    );
  // Tabloda eylem sütunu dar kalsın diye Kaldır Ayrıntı satırındadır; kartta eylemlerdedir.
  const removeRow = (l: LineView) => (
    <div className="lineremove">
      <p>
        {lineRemovable(l)
          ? "Hattı kaldır: WhatsApp oturumu kapatılır, hat listeden çıkar; sohbet ve mesajlar silinmez."
          : MAIN_LINE_REASON}
      </p>
      {removeButton(l)}
    </div>
  );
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
        {view !== "table" && removeButton(l)}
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
            <button type="button" className="btn btn--sm" onClick={() => void connect(l)}>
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
      <header className="pagehead">
        <div className="pagehead__text">
          <h1 className="pagehead__title">WhatsApp hatları</h1>
          <p className="pagehead__sub">Hat bağlantısı, QR ile bağlama ve gönderim kullanımı</p>
        </div>
      </header>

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
            const name = free.find((u) => u.id === userId)?.name ?? "Kullanıcı";
            if (userId) {
              void act(
                api.createLine(userId),
                `${name} için hat açıldı. Şimdi satırdaki Bağla'ya basıp QR'ı telefondan okutun.`,
                "Hat açılamadı: kullanıcının zaten hattı olabilir ya da kullanıcı askıda. Liste yenilendi.",
              ).then((ok) => ok && void loadUsers());
            }
          }}
        >
          <div className="kpi__text">
            <span className="kpi__label" id="newline-title">
              Yeni hat aç
            </span>
            {/* Düğme hiç gizlenmez: açılamıyorsa kapalıdır ve nedeni altında yazar. */}
            <span className="kpi__row">
              <select
                name="userId"
                id="newline-user"
                aria-label="Hattı olmayan kullanıcı"
                aria-describedby="newline-note"
                disabled={block !== null}
              >
                {free.length === 0 && <option value="">Hattı olmayan kullanıcı yok</option>}
                {free.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
              <button
                className="btn btn--primary"
                disabled={block !== null}
                aria-describedby="newline-note"
              >
                <Icon name="plus" /> Hat aç
              </button>
            </span>
            <span
              id="newline-note"
              className={block && block !== "loading" ? "kpi__note kpi__note--warn" : "kpi__note"}
            >
              {block === null ? (
                <>Her kullanıcıya en çok bir hat. {free.length} kullanıcıya daha hat açılabilir.</>
              ) : (
                <>
                  {NEW_LINE_BLOCK_TEXT[block]}{" "}
                  {block === "users_failed" && (
                    <button type="button" className="link" onClick={() => void loadUsers()}>
                      Yeniden dene
                    </button>
                  )}
                  {block === "no_free_user" && <a href="#/users">Kullanıcı ekle</a>}
                </>
              )}
            </span>
          </div>
        </form>
      </div>

      <LinesHelp
        activeUsers={users ? users.length : null}
        userLines={lines.filter((l) => l.userId !== null).length}
        freeUsers={users ? free.length : null}
        defaultOpen={lines.length <= 1}
      />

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
            description="Her kullanıcıya bir hat açılır: yukarıdaki Yeni hat aç kartında kişiyi seçin, sonra satırdaki Bağla ile QR okutun."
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
                          {removeRow(l)}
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

      <ArchivedLines rows={archived} failed={archivedFailed} onRetry={() => void loadArchived()} />

      {removing && (
        <ConfirmDialog
          title={`${removing.line.name} hattı kaldırılsın mı?`}
          description="Hat listeden çıkar ve bu hat yeniden açılmaz; gerekirse aynı kişiye yeni hat açarsınız."
          will={[
            "WhatsApp oturumu kapatılır; telefondaki Bağlı cihazlar listesinden panel çıkar.",
            "Hat bu listeden kalkar; bu numaradan yeni mesaj alınmaz.",
            "Bu hattın sohbetlerinden yanıt gönderilemez; danışman bu sohbetleri artık görmez.",
            "Kişiye Yeni hat aç ile yeniden hat açılabilir (yeni QR).",
          ]}
          wont={[
            "Sohbetler ve mesajlar silinmez; yönetici Gelen kutusunda ve Kaldırılan hatlar listesinde görür.",
            "İç notlar, etiketler ve Zoho'daki kayıtlar silinmez.",
            "Kullanıcı hesabı silinmez ya da askıya alınmaz.",
          ]}
          confirmLabel="Hattı kaldır"
          busyLabel="Kaldırılıyor…"
          busy={removing.busy}
          error={removing.error}
          onConfirm={() => void remove()}
          onCancel={() => setRemoving(null)}
        />
      )}

      {/* İşlem sonucu ve sınır verisi uyarısı: sayfa altına yapışık; tablo/kart satırları kaymaz. */}
      <PageNotices
        alert={
          <>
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
