import { useMemo } from "react";

import { FILTER_LABELS } from "../../domain/chats";
import type { Chat } from "../../domain/types";
import { formatSeconds, previewOf } from "../../domain/format";
import { useWorkspace } from "../../state/workspace";
import { Avatar } from "../ui/Avatar";
import { EmptyState } from "../ui/EmptyState";
import { Icon } from "../ui/Icon";
import { Tag } from "../ui/StatusPill";

export function ChatRow({
  chat,
  active,
  onSelect,
}: {
  chat: Chat;
  active: boolean;
  onSelect: () => void;
}) {
  const last = chat.messages[chat.messages.length - 1];

  return (
    <li>
      <button
        type="button"
        className={active ? "chatrow is-active" : "chatrow"}
        aria-current={active ? "true" : undefined}
        onClick={onSelect}
      >
        <Avatar name={chat.name} />
        <span className="chatrow__body">
          <span className="chatrow__top">
            <span className="chatrow__name">
              <span className="chatrow__nametext">{chat.name}</span>
              {chat.kind === "group" ? <Tag tone="info">grup</Tag> : null}
              {chat.favourite ? (
                <Icon name="star" className="chatrow__star" />
              ) : null}
            </span>
            <span className="chatrow__time">{chat.lastActivity}</span>
          </span>
          <span className="chatrow__bottom">
            <span className="chatrow__preview">
              <Icon name="whatsapp" className="chatrow__channel" />
              <span className="chatrow__text">
                {last?.body.type === "audio"
                  ? `Ses kaydı · ${formatSeconds(last.body.seconds)}`
                  : previewOf(last)}
              </span>
            </span>
            {chat.unread > 0 ? (
              <span className="chatrow__badge" aria-label={`${chat.unread} okunmamış`}>
                {chat.unread}
              </span>
            ) : null}
          </span>
        </span>
      </button>
    </li>
  );
}

export function ChatList({
  onSelect,
  activeId,
}: {
  onSelect: (id: string) => void;
  activeId: string | null;
}) {
  const {
    visibleChats,
    status,
    demo,
    filter,
    query,
    setQuery,
    counts,
    reload,
  } = useWorkspace();

  const title = useMemo(
    () => FILTER_LABELS.find((item) => item.id === filter)?.label ?? "Tümü",
    [filter],
  );

  return (
    <section className="list" aria-label="Sohbet listesi">
      <div className="list__top">
        <div className="search">
          <Icon name="search" />
          <input
            className="search__input"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Ad, kimlik veya mesajda ara"
            aria-label="Sohbetlerde ara"
          />
          {query.length > 0 ? (
            <button
              type="button"
              className="search__clear"
              onClick={() => setQuery("")}
              aria-label="Aramayı temizle"
            >
              <Icon name="close" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="list__head">
        <h1 className="list__title">
          {title}
          <span className="list__count">{visibleChats.length}</span>
        </h1>
        <button type="button" className="iconbtn" disabled title="Sıralama (yakında)">
          <Icon name="filter" />
        </button>
      </div>

      {status === "loading" ? (
        <>
          <span className="sr-only" role="status">
            Sohbetler yükleniyor
          </span>
          <ul className="chatlist" aria-busy="true" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((index) => (
              <li key={index} className="chatrow chatrow--skeleton">
                <span className="skeleton skeleton--avatar" />
                <span className="chatrow__body">
                  <span className="skeleton skeleton--line" />
                  <span className="skeleton skeleton--line skeleton--short" />
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {status === "error" || demo === "error" ? (
        <EmptyState
          icon="alert"
          title="Sohbetler yüklenemedi"
          description="Bağlantıyı kontrol edip yeniden deneyin."
        >
          <button type="button" className="btn btn--primary" onClick={reload}>
            Yeniden dene
          </button>
        </EmptyState>
      ) : null}

      {status === "ready" && demo === "empty" ? (
        <EmptyState
          icon="inbox"
          title="Henüz sohbet yok"
          description="Hat bağlandığında gelen mesajlar burada listelenir."
        />
      ) : null}

      {status === "ready" && demo !== "empty" && demo !== "error" ? (
        visibleChats.length > 0 ? (
          <ul className="chatlist">
            {visibleChats.map((chat) => (
              <ChatRow
                key={chat.id}
                chat={chat}
                active={chat.id === activeId}
                onSelect={() => onSelect(chat.id)}
              />
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={query.length > 0 ? "search" : "inbox"}
            title={query.length > 0 ? "Sonuç yok" : "Bu filtrede sohbet yok"}
            description={
              query.length > 0
                ? `"${query}" için eşleşen sohbet bulunamadı.`
                : `${title} filtresinde şu an sohbet bulunmuyor.`
            }
          >
            {query.length > 0 ? (
              <button type="button" className="btn" onClick={() => setQuery("")}>
                Aramayı temizle
              </button>
            ) : null}
          </EmptyState>
        )
      ) : null}

      <div className="list__foot">
        <span>{counts.all} açık sohbet</span>
        <span className="list__foot-dot" aria-hidden="true" />
        <span>salt okunur</span>
      </div>
    </section>
  );
}
