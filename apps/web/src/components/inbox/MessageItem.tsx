import { clock } from "../../domain/format";
import type { MessageView } from "../../services/api";
import { Icon } from "../ui/Icon";

const TICKS = {
  failed: ["!", "gönderilemedi"],
  sent: ["✓", "gönderildi"],
  delivered: ["✓✓", "iletildi"],
  read: ["✓✓", "okundu"],
  played: ["✓✓", "dinlendi"],
} as const;

function Media({ message, onImage }: { message: MessageView; onImage: (src: string) => void }) {
  const src = `/api/media/${message.id}`;
  if (message.media === "image") {
    return (
      <button type="button" className="msg__image" onClick={() => onImage(src)}>
        <img src={src} alt="Fotoğraf, büyütmek için tıklayın" />
      </button>
    );
  }
  if (message.media === "audio") return <audio controls preload="metadata" src={src} />;
  if (message.media === "video") return <video controls preload="metadata" src={src} />;
  if (message.media === "file") {
    return (
      <a className="msg__file" href={src}>
        <Icon name="file" />
        <span>{message.fileName ?? "Belge"}</span>
        <Icon name="download" />
      </a>
    );
  }
  return (
    <span className="msg__missing">
      <Icon name="alert" /> Medya alınamadı: türü desteklenmiyor, çok büyük veya indirilemedi.
    </span>
  );
}

export function MessageItem({
  message,
  onImage,
}: {
  message: MessageView;
  onImage: (src: string) => void;
}) {
  const out = message.direction === "out";
  const tick = out && message.delivery ? TICKS[message.delivery] : null;
  const bubble = (
    <div className={out ? "msg msg--out" : "msg"}>
      {message.type === "media" && <Media message={message} onImage={onImage} />}
      {message.text && <span className="msg__text">{message.text}</span>}
      <span className="msg__meta">
        {clock(message.sentAt)}
        {tick && (
          <span className={`tick tick--${message.delivery}`} title={tick[1]} aria-label={tick[1]}>
            {tick[0]}
          </span>
        )}
      </span>
    </div>
  );
  // Gönderilemedi: koyu yeşil balon üstünde kırmızı okunmaz; uyarı balonun altında, kum zeminde.
  if (message.delivery !== "failed" || !out) return bubble;
  return (
    <>
      {bubble}
      <p className="msg__failed">
        <Icon name="alert" /> Gönderilemedi
      </p>
    </>
  );
}
