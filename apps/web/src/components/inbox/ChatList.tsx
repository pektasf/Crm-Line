import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";

import { waited } from "../../domain/follow";
import { ago, listTime } from "../../domain/format";
import { DENSITY_PREF_KEY, readDensity, type Density } from "../../domain/shell";
import {
  activeFilterCount,
  ASSIGNS,
  chatTitle,
  emptyCopy,
  filterChats,
  lineTone,
  NO_OWNER,
  ownersOf,
  pillCounts,
  pillFilters,
  PILLS,
  rowLabel,
  STATUSES,
  WAIT_ALERT_MINUTES,
  type Assign,
  type ChatFilters,
  type Pill,
  type Status,
} from "../../domain/inbox";
import { globalKeyAction, listKeyAction, stepIndex } from "../../domain/shortcuts";
import { tagsOf } from "../../domain/tags";
import { keyTarget, shortcutsOn } from "../../lib/key-target";
import { inboxHash, viewHash } from "../../lib/route";
import type { StateView, TagView } from "../../services/api";
import { useNow } from "../../state/use-now";
import { OwnerSyncBar } from "./OwnerSyncBar";
import { BannerArea } from "../shell/BannerArea";
import { Badge } from "../ui/Badge";
import { EmptyState } from "../ui/EmptyState";
import { Icon } from "../ui/Icon";
import { Skeleton } from "../ui/Skeleton";
import { Wait } from "../ui/Wait";
import { LinePicker } from "./LinePicker";

/** Satırda en çok bu kadar etiket noktası; fazlası "+N". */
const MAX_TAG_DOTS = 3;
const HINT_ID = "chatlist-hint";
const ALERT_HINT_ID = "chatlist-alert-hint";
const STATUS_HINT_ID = "chatlist-status-hint";
const ALERT_HINT = `${WAIT_ALERT_MINUTES} dk ve daha uzun süredir yanıt bekleyen sohbetler`;

/** Liste süzgeçlerinin görünüm durumu (Inbox): haplar ve süzgeç penceresi. */
export interface ListFilters {
  query: string;
  lineId: string;
  pill: Pill;
  /** Süzgeç penceresinde: Bana atanan / Atanmamış (S3). */
  assign: Assign;
  status: Status;
  owner: string;
  tagId: string;
}

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function storedDensity(): Density {
  try {
    return readDensity(localStorage.getItem(DENSITY_PREF_KEY));
  } catch {
    return "compact";
  }
}

export function ChatList({
  state,
  me,
  selected,
  filters,
  onQuery,
  onLine,
  onPill,
  onAssign,
  onStatus,
  onTag,
  onOwner,
  onClear,
  offline,
  updatedAt,
  onRetry,
  isAdmin,
  userName,
}: {
  /** Danışmanda hat süzgeci ve "Hat" etiketi yoktur (tek hat, sahibi kendisi; ADR-021). */
  isAdmin: boolean;
  userName?: (userId: string | null) => string;
  state: StateView;
  /** Panel kullanıcısının adı ("Bana atanan"). */
  me: string;
  selected: string | null;
  filters: ListFilters;
  onQuery: (value: string) => void;
  onLine: (id: string) => void;
  onPill: (pill: Pill) => void;
  onAssign: (assign: Assign) => void;
  onStatus: (status: Status) => void;
  onTag: (id: string) => void;
  onOwner: (owner: string) => void;
  onClear: () => void;
  offline: boolean;
  updatedAt: number | null;
  onRetry: () => Promise<void>;
}) {
  const { chats, lines, tags } = state;
  const { query, lineId, pill, assign, status, owner, tagId } = filters;
  // Bekleme rozetleri, bekleme uyarısı ve "x sn önce" için saat; kopuklukta saniyelik, yoksa
  // yarım dakikalık. Süzgeç ve sayaç dakikaya yuvarlanmış anı kullanır.
  const now = useNow(offline ? 1_000 : 30_000);
  const minuteNow = Math.floor(now / 60_000) * 60_000;
  const alertNow = pill === "alert" ? minuteNow : 0;
  const chatFilters: ChatFilters = useMemo(
    () => ({
      query,
      lineId,
      ...pillFilters(pill),
      assign,
      status,
      owner,
      tagId,
      me,
      now: alertNow,
    }),
    [query, lineId, pill, assign, status, owner, tagId, me, alertNow],
  );
  const visible = useMemo(() => filterChats(chats, chatFilters), [chats, chatFilters]);
  const counts = useMemo(() => pillCounts(chats, lineId, minuteNow), [chats, lineId, minuteNow]);
  const [density, setDensity] = useState(storedDensity);
  const chooseDensity = (next: Density) => {
    setDensity(next);
    try {
      localStorage.setItem(DENSITY_PREF_KEY, next);
    } catch {
      // Depolama kapalıysa tercih yalnız bu oturumda geçerlidir.
    }
  };
  const listRef = useRef<HTMLUListElement>(null);
  const rows = useRef(new Map<string, HTMLLIElement>());
  const register = useCallback((id: string, el: HTMLLIElement | null) => {
    if (el) rows.current.set(id, el);
    else rows.current.delete(id);
  }, []);

  // Dolaşan tabindex: klavye odağı seçili sohbetten ayrılabilir (seçim odağı izlemez;
  // Enter açar). Seçim değişince odak tutucusu yeniden seçili sohbete döner.
  const [active, setActive] = useState<{ id: string; at: string | null } | null>(null);
  const has = (id: string | null | undefined) => !!id && visible.some((c) => c.id === id);
  const focusId =
    active && active.at === selected && has(active.id)
      ? active.id
      : has(selected)
        ? selected
        : (visible[0]?.id ?? null);

  const open = useCallback((id: string) => {
    window.location.hash = inboxHash(id);
  }, []);
  // Satır işlevi seçime bağlı olmasın (her seçimde tüm satırlar yeniden çizilmesin).
  const selectedRef = useRef(selected);
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);
  const onFocusRow = useCallback((id: string) => setActive({ id, at: selectedRef.current }), []);

  const onListKey = (e: ReactKeyboardEvent<HTMLUListElement>) => {
    const action = listKeyAction(e.key);
    if (!action || !focusId || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (action === "open") return open(focusId);
    const index = stepIndex(
      visible.findIndex((c) => c.id === focusId),
      visible.length,
      action,
    );
    const id = visible[index]?.id;
    if (!id) return;
    setActive({ id, at: selected });
    rows.current.get(id)?.focus();
  };

  // J/K: sonraki/önceki sohbeti açar (metin alanında, iletişim kutusunda ve tercih kapalıyken yok).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const action = globalKeyAction(
        {
          key: e.key,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          altKey: e.altKey,
          shiftKey: e.shiftKey,
          isComposing: e.isComposing,
          target: keyTarget(e.target),
        },
        shortcutsOn(),
      );
      if (!action) return;
      const index = stepIndex(
        visible.findIndex((c) => c.id === selected),
        visible.length,
        action,
      );
      const id = visible[index]?.id;
      if (!id) return;
      e.preventDefault();
      if (id !== selected) open(id);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [visible, selected, open]);

  // Sohbet değişince seçili satır görünür alana kayar; odak listedeyse onu izler.
  useEffect(() => {
    const el = selected ? rows.current.get(selected) : undefined;
    if (!el) return;
    if (listRef.current?.contains(document.activeElement)) el.focus({ preventScroll: true });
    el.scrollIntoView({ block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [selected]);

  const empty = visible.length === 0 ? emptyCopy(chats.length, chatFilters) : null;

  return (
    <section className="list" aria-labelledby="chatlist-title">
      <header className="list__head">
        {/* Görsel başlık üst çubuktaki konumdur; bölüm adı ekran okuyucuya kalır. */}
        <h1 id="chatlist-title" className="sr-only">
          Gelen kutusu
        </h1>
        <div className="list__top">
          <label className="search">
            <Icon name="search" />
            <input
              type="search"
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              placeholder="Ad, numara, Lead veya mesaj ara"
              aria-label="Sohbet ara"
            />
          </label>
          {isAdmin && (
            <LinePicker
              lines={lines}
              chats={chats}
              value={lineId}
              onChange={onLine}
              {...(userName ? { userName } : {})}
            />
          )}
          <FilterMenu
            assign={assign}
            status={status}
            owner={owner}
            tagId={tagId}
            owners={ownersOf(chats)}
            tags={tags}
            active={[assign, status, owner, tagId].filter(Boolean).length}
            density={density}
            onAssign={onAssign}
            onStatus={onStatus}
            onOwner={onOwner}
            onTag={onTag}
            onDensity={chooseDensity}
            onClear={onClear}
          />
        </div>
        {isAdmin && <OwnerSyncBar offline={offline} now={now} />}
        <p id={ALERT_HINT_ID} className="sr-only">
          {ALERT_HINT}
        </p>
        <div className="list__pills">
          <div className="seg" role="group" aria-label="Sohbetleri süz">
            {PILLS.map(([key, label]) => {
              // Dar listede yalnız ilk sözcük görünür ("Bekleme"); kalan görsel olarak gizlenir.
              const cut = label.indexOf(" ");
              const short = cut < 0 ? label : label.slice(0, cut);
              const rest = cut < 0 ? "" : label.slice(cut);
              return (
                <button
                  key={key}
                  type="button"
                  className="seg__btn"
                  aria-pressed={pill === key}
                  aria-describedby={key === "alert" ? ALERT_HINT_ID : undefined}
                  title={key === "alert" ? ALERT_HINT : undefined}
                  onClick={() => onPill(key)}
                >
                  <span className="seg__count">{counts[key]}</span>
                  <span className="seg__label">
                    {short}
                    {rest && <span className="seg__rest">{rest}</span>}
                  </span>
                </button>
              );
            })}
          </div>
          <span className="list__count mono">{visible.length} sohbet</span>
        </div>
        <FilterChips
          line={lines.find((l) => l.id === lineId)?.name ?? null}
          assign={ASSIGNS.find(([key]) => key === assign && key !== "")?.[1] ?? null}
          status={STATUSES.find(([key]) => key === status && key !== "")?.[1] ?? null}
          owner={owner ? (owner === NO_OWNER ? "Sahibi yok" : owner) : null}
          tag={tags.find((t) => t.id === tagId)?.name ?? null}
          onLine={() => onLine("")}
          onAssign={() => onAssign("")}
          onStatus={() => onStatus("")}
          onOwner={() => onOwner("")}
          onTag={() => onTag("")}
          onClear={onClear}
          count={activeFilterCount({ ...chatFilters, query: "" })}
        />
      </header>

      {/* Canlı bölge hep DOM'da (kopma anında duyurulur, süre etiketi duyurulmaz); görsel uyarı
          bandı gelip gidince kaydırılmış satırlar yerinde kalır (BannerArea, scope="parent"). */}
      <p className="sr-only" role="alert">
        {offline ? STALE_TEXT : ""}
      </p>
      <BannerArea className="list__staleslot" scope="parent">
        {offline && <StaleNotice updatedAt={updatedAt} now={now} onRetry={onRetry} />}
      </BannerArea>

      {empty ? (
        <EmptyState
          compact
          icon={empty.action === "lines" ? "phone" : "filter"}
          title={empty.title}
          description={empty.description}
        >
          {empty.action === "lines" ? (
            <a className="btn" href={viewHash(isAdmin ? "lines" : "myline")}>
              {isAdmin ? "Hatlara git" : "Hattıma git"}
            </a>
          ) : (
            <button type="button" className="btn" onClick={onClear}>
              Süzgeçleri temizle
            </button>
          )}
        </EmptyState>
      ) : (
        <>
          <p id={HINT_ID} className="sr-only">
            Ok tuşlarıyla gezin, Enter ile açın. J sonraki, K önceki sohbet.
          </p>
          <ul
            ref={listRef}
            role="listbox"
            aria-label={`Sohbetler, ${visible.length}`}
            aria-describedby={HINT_ID}
            className={[
              "list__rows",
              density === "comfy" && "list__rows--comfy",
              offline && "list__rows--stale",
            ]
              .filter(Boolean)
              .join(" ")}
            onKeyDown={onListKey}
          >
            {visible.map((c) => {
              const title = chatTitle(c);
              const time = listTime(c.lastAt);
              const line = lines.find((l) => l.id === c.lineId);
              const chatTags = tagsOf(c.tagIds, tags);
              const preview = c.preview ?? "Medya";
              return (
                <ChatRow
                  key={c.id}
                  id={c.id}
                  title={title}
                  time={time}
                  lastAt={c.lastAt}
                  preview={preview}
                  outgoing={c.lastDirection === "out"}
                  lineName={line?.name ?? "Hat"}
                  showLine={isAdmin}
                  tone={lineTone(lines, c.lineId)}
                  unread={c.unread}
                  waitingSince={c.waitingSince}
                  now={c.waitingSince ? minuteNow : 0}
                  zohoError={c.zohoError}
                  tags={chatTags}
                  selected={c.id === selected}
                  tabbable={c.id === focusId}
                  label={rowLabel({
                    title,
                    unread: c.unread,
                    wait: c.waitingSince ? waited(c.waitingSince, minuteNow).text : null,
                    lineName: line?.name ?? "Hat",
                    time,
                    preview: `${c.lastDirection === "out" ? "Yanıt: " : ""}${preview}`,
                    tags: chatTags.map((t) => t.name),
                    zohoError: !!c.zohoError,
                  })}
                  onOpen={open}
                  onFocusRow={onFocusRow}
                  register={register}
                />
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

const STALE_TEXT = "Bağlantı koptu; liste güncel olmayabilir.";

/** Bağlantı koptu: son veri soluk kalır; uyarı bir kez duyurulur, süre etiketi canlı değildir. */
function StaleNotice({
  updatedAt,
  now,
  onRetry,
}: {
  updatedAt: number | null;
  now: number;
  onRetry: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="list__stale">
      <p>
        <Icon name="alert" /> {STALE_TEXT}
      </p>
      <span className="list__ago">
        {updatedAt ? `Son güncelleme ${ago(updatedAt, now)}` : "Henüz güncellenmedi"}
      </span>
      <button
        type="button"
        className="btn btn--sm"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void onRetry().finally(() => setBusy(false));
        }}
      >
        <Icon name="refresh" /> {busy ? "Deneniyor…" : "Yeniden dene"}
      </button>
    </div>
  );
}

type RowProps = {
  id: string;
  title: string;
  time: string;
  lastAt: string;
  preview: string;
  outgoing: boolean;
  lineName: string;
  /** Danışmanda hat etiketi çizilmez. */
  showLine: boolean;
  tone: number;
  unread: number;
  waitingSince: string | null;
  /** Bekleme rozetinin hesaplandığı dakika; bekleme yoksa 0 (satır gereksiz çizilmez). */
  now: number;
  zohoError: string | null;
  tags: TagView[];
  selected: boolean;
  tabbable: boolean;
  label: string;
  onOpen: (id: string) => void;
  onFocusRow: (id: string) => void;
  register: (id: string, el: HTMLLIElement | null) => void;
};

const tagKey = (tags: TagView[]) => tags.map((t) => `${t.id}:${t.color}:${t.name}`).join("|");

/**
 * Bellekli satır: yoklama/SSE sonrası yalnız değişen satır yeniden çizilir. Karşılaştırma kimlik,
 * lastAt, okunmamış, bekleme, etiketler ve bunlardan türeyen metinler üzerindendir; işlevler
 * kararlıdır (useCallback).
 */
function sameRow(a: RowProps, b: RowProps): boolean {
  for (const key of Object.keys(a) as (keyof RowProps)[]) {
    if (key === "tags") continue;
    if (a[key] !== b[key]) return false;
  }
  return tagKey(a.tags) === tagKey(b.tags);
}

const ChatRow = memo(function ChatRow(p: RowProps) {
  const extra = p.tags.length - MAX_TAG_DOTS;
  return (
    <li
      ref={(el) => p.register(p.id, el)}
      role="option"
      aria-selected={p.selected}
      aria-label={p.label}
      tabIndex={p.tabbable ? 0 : -1}
      className={["chatrow", p.selected && "chatrow--selected", p.unread > 0 && "chatrow--unread"]
        .filter(Boolean)
        .join(" ")}
      onClick={() => p.onOpen(p.id)}
      onFocus={() => p.onFocusRow(p.id)}
    >
      <div className="chatrow__body">
        <div className="chatrow__top">
          {p.unread > 0 && <span className="chatrow__dot" />}
          <span className="chatrow__name">{p.title}</span>
          {p.zohoError && (
            <span className="chatrow__zoho" title={p.zohoError}>
              <Icon name="alert" />
            </span>
          )}
          <time className="chatrow__time mono" dateTime={p.lastAt}>
            {p.time}
          </time>
        </div>
        <p className="chatrow__preview">
          {p.outgoing && <span className="chatrow__out">Yanıt: </span>}
          {p.preview}
        </p>
        <div className="chatrow__bottom">
          {p.showLine && (
            <span className={`chatrow__line line-tone-${p.tone}`} title={`Hat: ${p.lineName}`}>
              <span className="chatrow__linedot" />
              <span className="chatrow__linename">{p.lineName}</span>
            </span>
          )}
          {p.waitingSince && <Wait since={p.waitingSince} now={p.now} compact />}
          {p.tags.length > 0 && (
            <span className="chatrow__tags">
              {p.tags.slice(0, MAX_TAG_DOTS).map((t) => (
                <span key={t.id} className={`tagdot tag--${t.color}`} title={t.name} />
              ))}
              {extra > 0 && <span className="chatrow__more">+{extra}</span>}
            </span>
          )}
          {p.unread > 0 && (
            <Badge tone="accent" className="chatrow__unread">
              {p.unread > 99 ? "99+" : p.unread}
            </Badge>
          )}
        </div>
      </div>
    </li>
  );
}, sameRow);

/** Veri gelmeden: iskelet satırlar (sabit yükseklik) ya da bağlantı hatası + yeniden dene. */
export function ChatListPlaceholder({
  offline,
  onRetry,
}: {
  offline: boolean;
  onRetry: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <section className="list" aria-labelledby="chatlist-title" aria-busy={!offline}>
      <header className="list__head">
        <h1 id="chatlist-title" className="sr-only">
          Gelen kutusu
        </h1>
        <div className="list__top" aria-hidden="true">
          <span className="skel skel--field" />
        </div>
      </header>
      {offline ? (
        <EmptyState
          compact
          alert
          icon="alert"
          title="Sohbetler yüklenemedi"
          description="Panel sunucusuna ulaşılamıyor. Bağlantınızı denetleyip yeniden deneyin."
        >
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void onRetry().finally(() => setBusy(false));
            }}
          >
            <Icon name="refresh" /> {busy ? "Deneniyor…" : "Yeniden dene"}
          </button>
        </EmptyState>
      ) : (
        <div className="list__rows">
          <p className="sr-only" role="status">
            Sohbetler yükleniyor…
          </p>
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="chatrow chatrow--skel" aria-hidden="true">
              <div className="chatrow__body">
                <div className="chatrow__top">
                  <Skeleton width={i % 2 ? "md" : "lg"} />
                  <Skeleton width="xs" />
                </div>
                <div className="chatrow__preview">
                  <Skeleton width={i % 3 ? "full" : "lg"} />
                </div>
                <div className="chatrow__bottom">
                  <Skeleton shape="pill" width="sm" />
                  <Skeleton shape="pill" width="xs" />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * Süzgeç penceresi: atama (Bana atanan / Atanmamış, S3), durum, sahip, etiket ve satır yoğunluğu.
 * Esc kapatır, odak düğmeye döner.
 */
function FilterMenu(p: {
  assign: Assign;
  status: Status;
  owner: string;
  tagId: string;
  owners: string[];
  tags: TagView[];
  active: number;
  density: Density;
  onAssign: (assign: Assign) => void;
  onStatus: (status: Status) => void;
  onOwner: (owner: string) => void;
  onTag: (id: string) => void;
  onDensity: (density: Density) => void;
  onClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        setOpen(false);
        button.current?.focus();
        return;
      }
      if (root.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div className="picker" ref={root}>
      <button
        ref={button}
        type="button"
        className="btn btn--icon filterbtn"
        aria-expanded={open}
        aria-controls="chatlist-filters"
        aria-label={p.active > 0 ? `Süzgeçler, ${p.active} etkin` : "Süzgeçler"}
        title="Süzgeçler"
        onClick={() => setOpen(!open)}
      >
        <Icon name="filter" />
        {p.active > 0 && (
          <span className="filterbtn__count" aria-hidden="true">
            {p.active}
          </span>
        )}
      </button>
      {open && (
        <div className="picker__panel card filtermenu" id="chatlist-filters">
          <label>
            Atama
            <select value={p.assign} onChange={(e) => p.onAssign(e.target.value as Assign)}>
              {ASSIGNS.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Durum
            <select
              value={p.status}
              aria-describedby={STATUS_HINT_ID}
              onChange={(e) => p.onStatus(e.target.value as Status)}
            >
              {STATUSES.map(([key, label]) => (
                <option key={key} value={key}>
                  {key === "" ? "Tümü" : label}
                </option>
              ))}
            </select>
            <small id={STATUS_HINT_ID} className="filtermenu__hint">
              “Yanıt bekliyor” süresine bakmadan bekleyen tüm sohbetleri gösterir; “Bekleme uyarısı”
              hapı yalnız {WAIT_ALERT_MINUTES} dk ve üzerini.
            </small>
          </label>
          <label>
            Zoho sahibi
            <select value={p.owner} onChange={(e) => p.onOwner(e.target.value)}>
              <option value="">Tümü</option>
              {p.owners.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
              <option value={NO_OWNER}>Sahibi yok</option>
            </select>
          </label>
          {p.tags.length > 0 && (
            <label>
              Etiket
              <select value={p.tagId} onChange={(e) => p.onTag(e.target.value)}>
                <option value="">Tümü</option>
                {p.tags.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="filtermenu__field">
            <span id="density-label">Satır yoğunluğu</span>
            <div className="segmented" role="group" aria-labelledby="density-label">
              {(
                [
                  ["compact", "Sıkı"],
                  ["comfy", "Rahat"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className="segmented__btn"
                  aria-pressed={p.density === key}
                  onClick={() => p.onDensity(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <button type="button" className="link" onClick={p.onClear}>
            Süzgeçleri temizle
          </button>
        </div>
      )}
    </div>
  );
}

/** Etkin süzgeçler: tek tek kaldırılabilir çipler + hepsini temizle. */
function FilterChips(p: {
  line: string | null;
  assign: string | null;
  status: string | null;
  owner: string | null;
  tag: string | null;
  onLine: () => void;
  onAssign: () => void;
  onStatus: () => void;
  onOwner: () => void;
  onTag: () => void;
  onClear: () => void;
  count: number;
}) {
  if (p.count === 0) return null;
  const chips = [
    p.line && (["Hat", p.line, p.onLine, "Hat"] as const),
    p.assign && (["Atama", p.assign, p.onAssign, "Atama"] as const),
    p.status && (["Durum", p.status, p.onStatus, "Durum"] as const),
    p.owner && (["Sahip", p.owner, p.onOwner, "Sahip"] as const),
    p.tag && (["Etiket", p.tag, p.onTag, "Etiket"] as const),
  ].filter((c) => !!c);
  return (
    <div className="fchips">
      {chips.map(([key, value, remove, label]) => (
        <span key={key} className="fchip">
          <span className="fchip__text">
            {label}: {value}
          </span>
          <button
            type="button"
            className="fchip__x"
            aria-label={`${label} süzgecini kaldır`}
            onClick={remove}
          >
            <Icon name="close" />
          </button>
        </span>
      ))}
      <button type="button" className="link fchips__clear" onClick={p.onClear}>
        Temizle
      </button>
    </div>
  );
}
