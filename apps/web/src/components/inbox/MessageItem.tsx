import type { Message } from "../../domain/types";
import { Avatar } from "../ui/Avatar";
import { Icon } from "../ui/Icon";
import { AudioMessage } from "./AudioMessage";
import { ToothXray } from "./ToothXray";

export function MessageItem({
  message,
  chatName,
  showReceipt = false,
  onOpenImage,
  onRetryMedia,
}: {
  message: Message;
  chatName: string;
  showReceipt?: boolean;
  onOpenImage: (alt: string) => void;
  onRetryMedia: (id: string) => void;
}) {
  const isOut = message.direction === "out";
  const author = message.author ?? chatName;
  const { body } = message;
  const showAuthor = message.author !== undefined;

  return (
    <article
      id={`msg-${message.id}`}
      tabIndex={-1}
      className={isOut ? "msg msg--out" : "msg msg--in"}
    >
      {isOut ? null : <Avatar name={author} size="xs" />}

      <div className="msg__wrap">
        <div className="msg__bubble">
          {showAuthor ? <span className="msg__author">{message.author}</span> : null}

          {body.type === "text" ? <p className="msg__text">{body.text}</p> : null}

          {body.type === "image" ? (
            <button
              type="button"
              className="msg__image"
              onClick={() => onOpenImage(body.alt)}
              aria-label={`${body.alt} görselini büyüt`}
            >
              <ToothXray label={body.alt} />
            </button>
          ) : null}

          {body.type === "audio" ? <AudioMessage seconds={body.seconds} /> : null}

          {body.type === "file" ? (
            <div className="file">
              <span className="file__icon">
                <Icon name="file" />
              </span>
              <span className="file__body">
                <span className="file__name">{body.name}</span>
                <span className="file__size">{body.size}</span>
              </span>
              <button
                type="button"
                className="file__action"
                disabled
                title="Önizlemede dosya indirme kapalı"
                aria-label={`${body.name} indir (önizlemede kapalı)`}
              >
                <Icon name="download" />
              </button>
            </div>
          ) : null}

          {body.type === "unavailable" ? (
            <div className="unavail">
              <Icon name="alert" />
              <span>{body.reason}</span>
              <button
                type="button"
                className="unavail__retry"
                onClick={() => onRetryMedia(message.id)}
              >
                Tekrar dene
              </button>
            </div>
          ) : null}
        </div>

        <span className="msg__meta">
          {message.at}
          {isOut && showReceipt ? (
            <span className="msg__receipt" title="Okundu" aria-label="Okundu">
              <Icon name="check" className="msg__tick" />
              <Icon name="check" className="msg__tick" />
            </span>
          ) : null}
        </span>
      </div>

      {isOut ? <Avatar name="Siz Yönetici" size="xs" /> : null}
    </article>
  );
}
