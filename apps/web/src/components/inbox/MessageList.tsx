import { useEffect, useRef } from "react";

import type { Chat, DayKey, DemoMode } from "../../domain/types";
import { EmptyState } from "../ui/EmptyState";
import { Icon } from "../ui/Icon";
import { MessageItem } from "./MessageItem";

const DAY_LABEL: Record<DayKey, string> = { today: "Bugün", yesterday: "Dün" };

export function MessageList({
  chat,
  demo,
  onOpenImage,
  onRetryMedia,
}: {
  chat: Chat;
  demo: DemoMode;
  onOpenImage: (alt: string) => void;
  onRetryMedia: (id: string) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = listRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [chat.id, chat.messages.length, demo]);

  if (chat.messages.length === 0) {
    return (
      <div className="messages">
        <EmptyState
          compact
          icon="inbox"
          title="Mesaj yok"
          description="Bu sohbette henüz mesaj bulunmuyor."
        />
      </div>
    );
  }

  let lastDay: DayKey | null = null;
  const lastOutId = [...chat.messages].reverse().find((message) => message.direction === "out")?.id;

  return (
    <div className="messages" ref={listRef} tabIndex={0} aria-label={`${chat.name} mesajları`}>
      {chat.messages.map((message, index) => {
        const showDay = message.day !== lastDay;
        lastDay = message.day;
        const showGap = demo === "gap" && index === chat.messages.length - 1;

        return (
          <div key={message.id} className="messages__block">
            {showDay ? (
              <div className="daychip">
                <span>{DAY_LABEL[message.day]}</span>
              </div>
            ) : null}

            {showGap ? (
              <div className="gaprow" role="status" aria-live="polite">
                <Icon name="alert" />
                <span>10:12 – 10:40 arasında mesaj alınmadı</span>
              </div>
            ) : null}

            <MessageItem
              message={message}
              chatName={chat.name}
              showReceipt={message.id === lastOutId}
              onOpenImage={onOpenImage}
              onRetryMedia={onRetryMedia}
            />
          </div>
        );
      })}
    </div>
  );
}
