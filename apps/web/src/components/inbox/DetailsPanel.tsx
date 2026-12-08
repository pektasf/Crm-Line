import type { Chat } from "../../domain/types";
import { Avatar } from "../ui/Avatar";
import { Icon } from "../ui/Icon";
import { Tag } from "../ui/StatusPill";

export function DetailsPanel({ chat }: { chat: Chat }) {
  const files = chat.messages.flatMap((message) =>
    message.body.type === "file"
      ? [{ id: message.id, name: message.body.name, size: message.body.size }]
      : [],
  );

  function revealMessage(id: string) {
    const node = document.getElementById(`msg-${id}`);
    node?.scrollIntoView({ behavior: "smooth", block: "center" });
    node?.focus({ preventScroll: true });
  }

  return (
    <aside className="details" aria-label="Sohbet detayları">
      <div className="details__head">
        <h2 className="details__title">Sohbet detayı</h2>
        <span className="muted small">salt okunur</span>
      </div>

      <section className="dcard">
        <div className="person">
          <Avatar name={chat.name} />
          <div className="person__body">
            <div className="person__name">{chat.name}</div>
            <div className="muted small">{chat.address}</div>
          </div>
        </div>
        <div className="pills">
          <Tag tone={chat.kind === "group" ? "info" : "neutral"}>
            {chat.kind === "group" ? "grup" : "birebir"}
          </Tag>
          <Tag tone={chat.status === "closed" ? "neutral" : "ok"}>
            {chat.status === "closed" ? "kapalı" : "açık"}
          </Tag>
          {chat.favourite ? <Tag tone="warn">favori</Tag> : null}
        </div>
      </section>

      <section className="dcard">
        <h3 className="dcard__title">Atama</h3>
        <div className="kvrow">
          <span className="muted">Sahip</span>
          <span>{chat.zoho?.owner ?? "—"}</span>
        </div>
        <div className="kvrow">
          <span className="muted">Durum</span>
          <span>{chat.unread > 0 ? "Okunmamış" : "Okundu"}</span>
        </div>
        <div className="kvrow">
          <span className="muted">Son mesaj</span>
          <span>{chat.lastActivity}</span>
        </div>
        <button type="button" className="btn btn--block" disabled title="Devretme yakında">
          Devret
        </button>
      </section>

      <section className="dcard">
        <h3 className="dcard__title">
          Etiketler
          <span className="muted small">+ ekle</span>
        </h3>
        <div className="pills">
          {chat.tags.length > 0 ? (
            chat.tags.map((tag) => (
              <Tag key={tag} tone="neutral">
                {tag}
              </Tag>
            ))
          ) : (
            <span className="muted small">Etiket yok</span>
          )}
        </div>
      </section>

      <section className="dcard">
        <h3 className="dcard__title">
          Zoho kaydı
          {chat.zoho ? (
            <Tag tone={chat.zoho.type === "lead" ? "warn" : "info"}>
              {chat.zoho.type === "lead" ? "Lead" : "Contact"}
            </Tag>
          ) : null}
        </h3>
        {chat.zoho ? (
          <>
            <div className="kvrow">
              <span className="muted">Kayıt</span>
              <span>{chat.zoho.id}</span>
            </div>
            <div className="kvrow">
              <span className="muted">Sahip</span>
              <span>{chat.zoho.owner}</span>
            </div>
            <div className="kvrow">
              <span className="muted">Bağ</span>
              <span>salt okunur</span>
            </div>
            <button type="button" className="linkbtn linkbtn--block" onClick={() => undefined}>
              Zoho'da aç
              <Icon name="link" />
            </button>
          </>
        ) : (
          <p className="muted small p0">
            Grup sohbetleri ve tanınmayan kişiler Zoho'ya otomatik eklenmez.
          </p>
        )}
      </section>

      <section className="dcard">
        <h3 className="dcard__title">
          Dosyalar
          <span className="muted small">{files.length}</span>
        </h3>
        {files.length > 0 ? (
          files.map((file) => (
            <button
              key={file.id}
              type="button"
              className="kvrow"
              onClick={() => revealMessage(file.id)}
              title="Mesaja git"
            >
              <span className="filemini">
                <Icon name="file" />
                {file.name}
              </span>
              <span className="muted small">{file.size}</span>
            </button>
          ))
        ) : (
          <p className="muted small p0">Bu sohbette dosya yok.</p>
        )}
      </section>

      <section className="dcard">
        <h3 className="dcard__title">Not</h3>
        <p className="muted small p0">
          Tüm içerik sahte veridir. Bu ekran bir tasarım önizlemesidir; mesaj gönderimi yapılmaz.
        </p>
      </section>
    </aside>
  );
}
