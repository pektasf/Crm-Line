import { listTime } from "../../domain/format";
import {
  chatTitle,
  filterChats,
  lineTone,
  NO_OWNER,
  ownersOf,
  tabCounts,
  TABS,
  type Tab,
} from "../../domain/inbox";
import { inboxHash } from "../../lib/route";
import type { StateView } from "../../services/api";
import { Avatar } from "../ui/Avatar";
import { Icon } from "../ui/Icon";
import { Wait } from "../ui/Wait";
import { tagsOf } from "../../domain/tags";
import { LinePicker } from "./LinePicker";

export function ChatList({
  state,
  selected,
  query,
  onQuery,
  lineId,
  onLine,
  tab,
  onTab,
  tagId,
  onTag,
  owner,
  onOwner,
}: {
  state: StateView;
  selected: string | null;
  query: string;
  onQuery: (value: string) => void;
  lineId: string;
  onLine: (id: string) => void;
  tab: Tab;
  onTab: (tab: Tab) => void;
  tagId: string;
  onTag: (id: string) => void;
  owner: string;
  onOwner: (owner: string) => void;
}) {
  const { chats, lines, tags } = state;
  const visible = filterChats(chats, { query, lineId, tab, owner, tagId });
  const counts = tabCounts(chats, lineId);
  const online = lines.filter((l) => l.status === "WORKING").length;

  return (
    <section className="list" aria-label="Sohbetler">
      <header className="list__head">
        <div className="list__top">
          <div>
            <h1>Gelen kutusu</h1>
            <p className="muted">
              {online}/{lines.length} hat bağlı
            </p>
          </div>
          <LinePicker lines={lines} chats={chats} value={lineId} onChange={onLine} />
        </div>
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
        <label className="search">
          <select
            value={owner}
            onChange={(e) => onOwner(e.target.value)}
            aria-label="Zoho sahibine göre süz"
          >
            <option value="">Sahip: tümü</option>
            {ownersOf(chats).map((name) => (
              <option key={name} value={name}>
                Sahip: {name}
              </option>
            ))}
            <option value={NO_OWNER}>Sahibi yok</option>
          </select>
        </label>
        <div className="tabs" role="group" aria-label="Süzgeç">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className="chip"
              aria-pressed={tab === key}
              onClick={() => onTab(key)}
            >
              {label} <span>{counts[key]}</span>
            </button>
          ))}
        </div>
        {tags.length > 0 && (
          <select
            className="tagfilter"
            value={tagId}
            aria-label="Etikete göre süz"
            onChange={(e) => onTag(e.target.value)}
          >
            <option value="">Tüm etiketler</option>
            {tags.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        )}
      </header>

      <ul className="list__rows">
        {visible.map((c) => (
          <li key={c.id}>
            <a
              href={inboxHash(c.id)}
              className={`chatrow line-tone-${lineTone(lines, c.lineId)}`}
              aria-current={c.id === selected ? "true" : undefined}
            >
              <Avatar name={chatTitle(c)} chatId={c.id} />
              <span className="chatrow__body">
                <span className="chatrow__line">
                  <b>{chatTitle(c)}</b>
                  <time>{listTime(c.lastAt)}</time>
                </span>
                <span className="chatrow__preview">
                  {c.lastDirection === "out" ? "Yanıt: " : ""}
                  {c.preview ?? "Medya"}
                </span>
                <span className="chatrow__line">
                  <span className="chatrow__tags">
                    <span className="linetag">
                      {lines.find((l) => l.id === c.lineId)?.name ?? "Hat"}
                    </span>
                    {tagsOf(c.tagIds, tags).map((t) => (
                      <span key={t.id} className={`tagdot tag--${t.color}`} title={t.name}>
                        <span className="sr-only">{t.name}</span>
                      </span>
                    ))}
                    {c.waitingSince && <Wait since={c.waitingSince} />}
                    {c.zohoError && (
                      <span className="warnmark" title={c.zohoError}>
                        <Icon name="alert" /> Zoho
                      </span>
                    )}
                  </span>
                  {c.unread > 0 && <span className="count">{c.unread}</span>}
                </span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      {visible.length === 0 && (
        <p className="muted pad">
          {chats.length === 0 ? "Henüz mesaj yok." : "Bu süzgece uyan sohbet yok."}
        </p>
      )}
    </section>
  );
}
