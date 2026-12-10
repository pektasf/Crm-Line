import { useEffect, useRef, useState } from "react";

import { clock, day, dayAndClock } from "../../domain/format";
import { placeGaps } from "../../../../sandbox/src/gap-marks";
import { chatTitle, lineTone } from "../../domain/inbox";
import { DEFAULT_HASH } from "../../lib/route";
import { navigate } from "../../lib/use-route";
import { api, type ChatView, type GapView, type StateView } from "../../services/api";
import { Avatar } from "../ui/Avatar";
import { Icon } from "../ui/Icon";
import { Wait } from "../ui/Wait";
import "./gaps.css";
import { Composer } from "./Composer";
import { MediaViewer } from "./MediaViewer";
import { MessageItem } from "./MessageItem";

export function Conversation({
  chat,
  state,
  offline,
  reload,
  detailsOpen,
  onDetails,
}: {
  chat: ChatView;
  state: StateView;
  offline: boolean;
  reload: () => Promise<void>;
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
  }, [messages.length]);

  return (
    <section className="thread" aria-label={`${chatTitle(chat)} sohbeti`}>
      <header className={`thread__head line-tone-${lineTone(state.lines, chat.lineId)}`}>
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
          <h2>{chatTitle(chat)}</h2>
          <p>
            <span className="linetag">{line?.name ?? "Hat"}</span>
            <span className="muted">{chat.owner ? `Sahip: ${chat.owner}` : "Sahip yok"}</span>
          </p>
        </div>
        {chat.waitingSince && <Wait since={chat.waitingSince} />}
        <button type="button" className="btn" aria-pressed={detailsOpen} onClick={onDetails}>
          <Icon name="panel" /> Zoho
        </button>
      </header>

      <div className="thread__messages" ref={thread}>
        {gapMarks(-1)}
        {messages.map((m, i) => (
          <div key={m.id} className="thread__item">
            {day(m.sentAt) !== (messages[i - 1] ? day(messages[i - 1]!.sentAt) : "") && (
              <div className="daychip">{day(m.sentAt)}</div>
            )}
            <MessageItem message={m} onImage={setImage} />
            {gapMarks(i)}
          </div>
        ))}
      </div>

      <Composer chat={chat} sending={state.sending} offline={offline} reload={reload} />
      {image && <MediaViewer src={image} onClose={() => setImage(null)} />}
    </section>
  );
}
