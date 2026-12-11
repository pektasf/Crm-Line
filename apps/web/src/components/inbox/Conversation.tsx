import { useEffect, useRef, useState } from "react";

import { clock, day, dayAndClock } from "../../domain/format";
import { placeGaps } from "../../../../sandbox/src/gap-marks";
import { chatTitle, lineTone, statusLabel } from "../../domain/inbox";
import { lineStatusTone } from "../../domain/shell";
import { noteSlots } from "../../domain/thread";
import { DEFAULT_HASH } from "../../lib/route";
import { navigate } from "../../lib/use-route";
import {
  api,
  type ChatView,
  type GapView,
  type NoteView,
  type StateView,
} from "../../services/api";
import { Avatar } from "../ui/Avatar";
import { Badge } from "../ui/Badge";
import { Icon } from "../ui/Icon";
import { Wait } from "../ui/Wait";
import "./gaps.css";
import { Composer } from "./Composer";
import { MediaViewer } from "./MediaViewer";
import { MessageItem } from "./MessageItem";

/** Çekmeceyi açan "Ayrıntılar" düğmesi: çekmece kapanınca odak buraya döner. */
export const DETAILS_TOGGLE_ID = "chat-details-toggle";

export function Conversation({
  chat,
  state,
  offline,
  reload,
  notes,
  detailsOpen,
  onDetails,
  isAdmin,
}: {
  isAdmin: boolean;
  chat: ChatView;
  state: StateView;
  offline: boolean;
  reload: () => Promise<void>;
  /** İç notlar: tuvalde mesajların arasında amber kart olarak (plan §Ekranlar). */
  notes: NoteView[];
  detailsOpen: boolean;
  onDetails: () => void;
}) {
  const [image, setImage] = useState<string | null>(null);
  const thread = useRef<HTMLDivElement>(null);
  const { messages } = state;
  const line = state.lines.find((l) => l.id === chat.lineId);
  const [gaps, setGaps] = useState<GapView[]>([]);
  const lineStatus = line?.status;

  // Kopukluk aralıkları: hat durumu değişince yeniden okunur.
  useEffect(() => {
    void api.gaps(chat.lineId).then(setGaps, () => setGaps([]));
  }, [chat.lineId, lineStatus]);
  const marks = placeGaps(
    messages.map((m) => m.sentAt),
    gaps,
  );
  const gapMarks = (after: number) =>
    marks
      .filter((m) => m.after === after)
      .map(({ gap }) => (
        <div key={gap.from} className="gapmark" role="note">
          {gap.to
            ? `${gap.kind === "panel" ? "Panel kapalıydı" : "Hat bağlantısı kesikti"} (${dayAndClock(gap.from)} – ${clock(gap.to)}): bu aralıkta mesaj alınmamış olabilir.`
            : `Hat bağlantısı ${dayAndClock(gap.from)} tarihinden beri kesik: yeni mesajlar alınmıyor olabilir.`}
        </div>
      ));

  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  }, [messages.length, notes.length]);
  const slots = noteSlots(
    messages.map((m) => m.sentAt),
    notes,
  );
  const noteCards = (slot: number) => slots[slot]!.map((n) => <NoteCard key={n.id} note={n} />);
  const status = line && line.status !== "WORKING" ? lineStatusTone(line.status) : null;

  return (
    <section className="thread" aria-label={`${chatTitle(chat)} sohbeti`}>
      <header className="thread__head">
        <button
          type="button"
          className="iconbtn thread__back"
          onClick={() => navigate(DEFAULT_HASH)}
          aria-label="Listeye dön"
        >
          <Icon name="back" />
        </button>
        <Avatar name={chatTitle(chat)} chatId={chat.id} />
        <div className="grow">
          <div className="thread__title">
            <h2>{chatTitle(chat)}</h2>
            <span className={`linepill line-tone-${lineTone(state.lines, chat.lineId)}`}>
              <span className="linepill__name">{line?.name ?? "Hat"}</span>
            </span>
            {status && line && (
              <Badge tone={status.tone} icon={status.icon}>
                {statusLabel(line.status)}
              </Badge>
            )}
          </div>
          {/* Telefon başlıkta gösterilmez (S7): api.info + audit chat.info üretirdi (K44). */}
          <p>
            <span className="muted">
              {chat.owner ? `Sahip: ${chat.owner}` : "Sahip yok"} ·{" "}
              {chat.lead ? `Lead: ${chat.lead}` : "Lead bağlı değil"}
            </span>
          </p>
        </div>
        {chat.waitingSince && <Wait since={chat.waitingSince} />}
        <button
          type="button"
          id={DETAILS_TOGGLE_ID}
          className="iconbtn thread__details"
          aria-label="Ayrıntılar"
          title="Ayrıntılar"
          aria-pressed={detailsOpen}
          aria-controls="chat-details"
          onClick={onDetails}
        >
          <Icon name="panel" />
        </button>
      </header>

      <div className="thread__messages" ref={thread}>
        <div className="thread__column">
          {gapMarks(-1)}
          {messages.length === 0 && notes.length === 0 && chat.count === 0 && (
            <p className="thread__none">Bu sohbette henüz mesaj yok.</p>
          )}
          {messages.map((m, i) => (
            <div key={m.id} className="thread__item">
              {noteCards(i)}
              {day(m.sentAt) !== (messages[i - 1] ? day(messages[i - 1]!.sentAt) : "") && (
                <div className="daychip">{day(m.sentAt)}</div>
              )}
              <MessageItem message={m} onImage={setImage} />
              {gapMarks(i)}
            </div>
          ))}
          {noteCards(messages.length)}
        </div>
      </div>

      <Composer
        chat={chat}
        sending={state.sending}
        offline={offline}
        reload={reload}
        isAdmin={isAdmin}
        lineName={line?.name ?? "Hat"}
      />
      {image && <MediaViewer src={image} onClose={() => setImage(null)} />}
    </section>
  );
}

/**
 * Tuvalde iç not: tam genişlik amber kart, kilit ikonu ve görünürlük metni ("Yalnız ekip /
 * Yalnız yönetici"); WhatsApp'a gitmez. Metin düz metindir.
 */
function NoteCard({ note }: { note: NoteView }) {
  return (
    <article className="notecard" aria-label={`İç not, ${note.author}`}>
      <header className="notecard__head">
        <Icon name="lock" />
        <span>
          İç not · {note.visibility === "admin" ? "Yalnız yönetici" : "Yalnız ekip"} · {note.author}
        </span>
        <time className="mono" dateTime={note.createdAt}>
          {clock(note.createdAt)}
        </time>
      </header>
      <p className="notecard__text">{note.text}</p>
    </article>
  );
}
