import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import { dayAndClock } from "../../domain/format";
import { chatTitle } from "../../domain/inbox";
import {
  api,
  type ChatView,
  type NoteView,
  type OwnerPeriodView,
  type TagView,
} from "../../services/api";
import { Badge } from "../ui/Badge";
import { Icon } from "../ui/Icon";
import { NotesSection } from "./NotesSection";
import { TagsSection } from "./TagsSection";

const TABS = [
  ["summary", "Özet"],
  ["person", "Kişi ve geçmiş"],
] as const;
type DetailsTab = (typeof TABS)[number][0];

/** Seçili sekme sohbet değişince korunur (bileşen sohbet başına yeniden kurulur). */
let lastTab: DetailsTab = "summary";

export function DetailsPanel({
  chat,
  tags,
  notes,
  canWriteNotes,
  isAdmin,
  reload,
  onClose,
}: {
  chat: ChatView;
  tags: TagView[];
  notes: NoteView[] | null;
  canWriteNotes: boolean;
  isAdmin: boolean;
  reload: () => Promise<void>;
  onClose: () => void;
}) {
  const [phone, setPhone] = useState<string | null | undefined>(undefined);
  const [history, setHistory] = useState<OwnerPeriodView[]>([]);
  const [tab, setTabState] = useState<DetailsTab>(lastTab);
  const tabRefs = useRef(new Map<DetailsTab, HTMLButtonElement>());
  const setTab = (next: DetailsTab) => {
    lastTab = next;
    setTabState(next);
  };

  useEffect(() => {
    void api
      .info(chat.id)
      .then((info) => setPhone(info.phone))
      .catch(() => setPhone(null));
  }, [chat.id]);

  useEffect(() => {
    void api
      .history(chat.id)
      .then(setHistory)
      .catch(() => setHistory([]));
  }, [chat.id, chat.owner, chat.count]);

  // Esc çekmeceyi kapatır; odak "Ayrıntılar" düğmesine döner (Inbox). İç öğe Esc'i kullandıysa
  // (defaultPrevented) dokunulmaz.
  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    e.preventDefault();
    onClose();
  };

  // Sekme deseni (APG): ←/→ sekmeler arasında gezer ve seçer, Home/End uçlara.
  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const index = TABS.findIndex(([key]) => key === tab);
    const next =
      e.key === "ArrowRight"
        ? (index + 1) % TABS.length
        : e.key === "ArrowLeft"
          ? (index - 1 + TABS.length) % TABS.length
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? TABS.length - 1
              : -1;
    if (next < 0) return;
    e.preventDefault();
    const key = TABS[next]![0];
    setTab(key);
    tabRefs.current.get(key)?.focus();
  };

  return (
    <aside
      className="details"
      id="chat-details"
      aria-label="Zoho ve kişi bilgisi"
      onKeyDown={onKey}
    >
      <header className="details__head">
        <div className="segmented" role="tablist" aria-label="Ayrıntılar" onKeyDown={onTabKey}>
          {TABS.map(([key, label]) => (
            <button
              key={key}
              ref={(el) => {
                if (el) tabRefs.current.set(key, el);
              }}
              type="button"
              role="tab"
              id={`details-tab-${key}`}
              className="segmented__btn"
              aria-selected={tab === key}
              aria-controls={`details-panel-${key}`}
              tabIndex={tab === key ? 0 : -1}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <button type="button" className="iconbtn" onClick={onClose} aria-label="Ayrıntıları kapat">
          <Icon name="close" />
        </button>
      </header>

      {tab === "summary" ? (
        <div
          className="details__body"
          role="tabpanel"
          id="details-panel-summary"
          aria-labelledby="details-tab-summary"
        >
          <section className="details__section" aria-labelledby="details-h-lead">
            <header className="details__sectionhead">
              <h3 id="details-h-lead" className="details__label">
                Zoho Lead
              </h3>
              {chat.zohoError ? (
                <Badge tone="warn" icon="alert">
                  Hata
                </Badge>
              ) : chat.lead ? (
                <Badge tone="ok" icon="check">
                  Bağlı
                </Badge>
              ) : (
                <Badge tone="neutral">Bağlı değil</Badge>
              )}
            </header>
            {chat.lead ? (
              <p className="details__lead">{chat.lead}</p>
            ) : (
              <p className="muted">Henüz bağlı değil</p>
            )}
            {chat.zohoError && (
              <p className="details__error">
                <Icon name="alert" /> {chat.zohoError}
              </p>
            )}
            <dl className="details__facts">
              <dt>Sahip</dt>
              <dd>{chat.owner ?? "yok"}</dd>
              <dt>Son mesaj</dt>
              <dd>
                {dayAndClock(chat.lastAt)} · {chat.lastDirection === "in" ? "gelen" : "giden"}
              </dd>
              <dt>Mesaj sayısı</dt>
              <dd className="details__num">{chat.count}</dd>
            </dl>
            {chat.leadUrl && (
              <a className="btn btn--sm" href={chat.leadUrl} target="_blank" rel="noreferrer">
                <Icon name="link" /> Zoho'da aç
              </a>
            )}
          </section>

          <TagsSection chat={chat} tags={tags} isAdmin={isAdmin} reload={reload} />
          <NotesSection notes={notes} canWrite={canWriteNotes} />
        </div>
      ) : (
        <div
          className="details__body"
          role="tabpanel"
          id="details-panel-person"
          aria-labelledby="details-tab-person"
        >
          <section className="details__section" aria-labelledby="details-h-person">
            <h3 id="details-h-person" className="details__label">
              Kişi
            </h3>
            <p className="details__name">
              {chat.name ?? (typeof phone === "string" && phone ? phone : chatTitle(chat))}
            </p>
            <dl className="details__facts">
              <dt>Telefon</dt>
              <dd className="details__phone mono">
                {phone === undefined ? (
                  <>
                    <span className="skel skel--w-sm" aria-hidden="true" />
                    <span className="sr-only">Yükleniyor</span>
                  </>
                ) : (
                  (phone ?? "Numara çözülemedi")
                )}
              </dd>
            </dl>
          </section>

          <section className="details__section" aria-labelledby="details-h-history">
            <h3 id="details-h-history" className="details__label">
              Sahiplik geçmişi
            </h3>
            {history.length === 0 && <p className="muted">Kayıt yok.</p>}
            <ol className="history">
              {history.map((p, i) => (
                <li key={i}>
                  <b>{p.owner ?? "Sahip kaydından önce"}</b>
                  {p.from && (
                    <small className="mono">
                      {dayAndClock(p.from)} – {p.to ? dayAndClock(p.to) : "şimdi"}
                    </small>
                  )}
                  <small>
                    {p.inbound} gelen, {p.outbound} giden ·{" "}
                    {p.lastOutboundAt ? `son yanıt ${dayAndClock(p.lastOutboundAt)}` : "yanıt yok"}
                  </small>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </aside>
  );
}
