import { useEffect, useState } from "react";

import { dayAndClock } from "../../domain/format";
import { chatTitle } from "../../domain/inbox";
import { api, type ChatView, type OwnerPeriodView, type TagView } from "../../services/api";
import { Avatar } from "../ui/Avatar";
import { Icon } from "../ui/Icon";
import { NotesSection } from "./NotesSection";
import { TagsSection } from "./TagsSection";

export function DetailsPanel({
  chat,
  tags,
  isAdmin,
  reload,
  onClose,
}: {
  chat: ChatView;
  tags: TagView[];
  isAdmin: boolean;
  reload: () => Promise<void>;
  onClose: () => void;
}) {
  const [phone, setPhone] = useState<string | null>(null);
  const [history, setHistory] = useState<OwnerPeriodView[]>([]);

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

  return (
    <aside className="details" aria-label="Zoho ve kişi bilgisi">
      <header className="details__head">
        <h2>Kişi ve Zoho</h2>
        <button type="button" className="iconbtn" onClick={onClose} aria-label="Paneli kapat">
          <Icon name="close" />
        </button>
      </header>

      <div className="details__who">
        <Avatar name={chatTitle(chat)} chatId={chat.id} size="lg" />
        <b>{chatTitle(chat)}</b>
        <span className="muted">{phone ?? "Numara çözülemedi"}</span>
      </div>

      <section className="card">
        <h3>Zoho Lead</h3>
        <p>{chat.lead ?? "Henüz bağlı değil"}</p>
        {chat.leadUrl && (
          <a className="btn" href={chat.leadUrl} target="_blank" rel="noreferrer">
            <Icon name="link" /> Zoho'da aç
          </a>
        )}
        {chat.zohoError && <p className="alert">{chat.zohoError}</p>}
        <dl>
          <dt>Sahip</dt>
          <dd>{chat.owner ?? "yok"}</dd>
          <dt>Son mesaj</dt>
          <dd>
            {dayAndClock(chat.lastAt)} · {chat.lastDirection === "in" ? "gelen" : "giden"}
          </dd>
          <dt>Mesaj sayısı</dt>
          <dd>{chat.count}</dd>
        </dl>
      </section>

      <TagsSection chat={chat} tags={tags} isAdmin={isAdmin} reload={reload} />
      <NotesSection chatId={chat.id} isAdmin={isAdmin} />

      <section className="card">
        <h3>Sahiplik geçmişi</h3>
        {history.length === 0 && <p className="muted">Kayıt yok.</p>}
        <ol className="history">
          {history.map((p, i) => (
            <li key={i}>
              <b>{p.owner ?? "Sahip kaydından önce"}</b>
              {p.from && (
                <small>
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
    </aside>
  );
}
