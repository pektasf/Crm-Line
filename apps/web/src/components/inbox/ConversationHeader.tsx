import type { Chat } from "../../domain/types";
import { navigate } from "../../lib/use-route";
import { DEFAULT_HASH } from "../../lib/route";
import { Avatar } from "../ui/Avatar";
import { Icon } from "../ui/Icon";
import { StatusPill, Tag } from "../ui/StatusPill";

export function ConversationHeader({
  chat,
  detailOpen,
  onToggleDetail,
}: {
  chat: Chat;
  detailOpen: boolean;
  onToggleDetail: () => void;
}) {
  return (
    <header className="convo__head">
      <button
        type="button"
        className="iconbtn convo__back"
        onClick={() => navigate(DEFAULT_HASH)}
        aria-label="Sohbet listesine dön"
      >
        <Icon name="back" />
      </button>

      <Avatar name={chat.name} />

      <div className="convo__id">
        <div className="convo__name">
          <span>{chat.name}</span>
          {chat.kind === "group" ? <Tag tone="info">grup</Tag> : null}
          <span className="badge-channel">
            <Icon name="whatsapp" />
            WhatsApp
          </span>
        </div>
        <div className="convo__sub">
          Test Hattı · {chat.address} ·{" "}
          {chat.kind === "group" ? "grup sohbeti, kayıt açmaz" : "birebir sohbet"}
        </div>
      </div>

      <div className="convo__actions">
        <StatusPill tone="ok">Bağlı</StatusPill>
        {chat.zoho ? (
          <button
            type="button"
            className="linkbtn"
            title="Zoho kaydı (demo)"
            onClick={() => undefined}
          >
            Zoho'da aç
            <Icon name="link" />
          </button>
        ) : (
          <span className="muted small">Zoho kaydı yok</span>
        )}
        <button
          type="button"
          className={detailOpen ? "iconbtn is-on" : "iconbtn"}
          onClick={onToggleDetail}
          aria-label={detailOpen ? "Detay panelini kapat" : "Detay panelini aç"}
          aria-pressed={detailOpen}
        >
          <Icon name="panel" />
        </button>
        <button type="button" className="iconbtn" disabled title="Diğer işlemler (yakında)">
          <Icon name="more" />
        </button>
      </div>
    </header>
  );
}
