import type { Chat } from "../../domain/types";
import { useWorkspace } from "../../state/workspace";
import { EmptyState } from "../ui/EmptyState";
import { Icon } from "../ui/Icon";
import { Composer } from "./Composer";
import { ConnectionBanner } from "./ConnectionBanner";
import { ConversationHeader } from "./ConversationHeader";
import { MessageList } from "./MessageList";

export function Conversation({
  chat,
  onOpenImage,
}: {
  chat: Chat | null;
  onOpenImage: (alt: string) => void;
}) {
  const { demo, status, detailOpen, toggleDetail, retryMedia } = useWorkspace();

  if (status === "loading") {
    return (
      <section className="convo" aria-busy="true">
        <div className="convo__head">
          <span className="skeleton skeleton--avatar" />
          <div className="convo__id">
            <span className="skeleton skeleton--line skeleton--short" />
            <span className="skeleton skeleton--line" />
          </div>
        </div>
        <div className="messages">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className={index % 2 === 0 ? "msg msg--in" : "msg msg--out"}>
              <div className="msg__bubble">
                <span className="skeleton skeleton--bubble" />
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (!chat) {
    return (
      <section className="convo convo--empty">
        <EmptyState
          icon="inbox"
          title="Sohbet seçin"
          description="Soldaki listeden bir sohbet açın. Mesajlar ve medya burada görünecek."
        />
      </section>
    );
  }

  return (
    <section className="convo" aria-label={`${chat.name} sohbeti`}>
      <ConversationBannerSlot demo={demo} />
      <ConversationHeader chat={chat} detailOpen={detailOpen} onToggleDetail={toggleDetail} />

      {demo === "restricted" ? (
        <div className="messages">
          <EmptyState
            icon="lock"
            title="Hat kısıtlı, mesaj alınmıyor"
            description="Kısıtı yalnızca WhatsApp tarafı kaldırabilir. Yeniden bağlanma otomatik yapılmaz."
          >
            <button type="button" className="btn" disabled>
              <Icon name="refresh" />
              Yeniden bağla (yakında)
            </button>
          </EmptyState>
        </div>
      ) : (
        <MessageList
          chat={chat}
          demo={demo}
          onOpenImage={onOpenImage}
          onRetryMedia={retryMedia}
        />
      )}

      <Composer />
    </section>
  );
}

function ConversationBannerSlot({ demo }: { demo: Parameters<typeof ConnectionBanner>[0]["demo"] }) {
  return <ConnectionBanner demo={demo} />;
}
