import { useCallback, useEffect, useRef, useState } from "react";

import type { ChatView, MessageView, StateView, OwnerPeriodView } from "../../src/api-types.js";
import { Follow, Wait } from "./Follow.js";
import { STATUS } from "./Lines.js";

const TICKS = {
  failed: ["!", "gönderilemedi"],
  sent: ["✓", "gönderildi"],
  delivered: ["✓✓", "iletildi"],
  read: ["✓✓", "okundu"],
  played: ["✓✓", "dinlendi"],
} as const;

function Media({ message: m }: { message: MessageView }) {
  const src = `/api/media/${m.id}`;
  if (m.media === "image") {
    return (
      <a href={src} target="_blank" rel="noreferrer">
        <img src={src} alt="Resim" />
      </a>
    );
  }
  if (m.media === "audio") return <audio controls preload="metadata" src={src} />;
  if (m.media === "video") return <video controls preload="metadata" src={src} />;
  if (m.media === "file") return <a href={src}>📄 {m.fileName ?? "Belge"}</a>;
  return <em>[medya alınamadı: türü desteklenmiyor, çok büyük veya indirilemedi]</em>;
}

const FILTERS = [
  ["all", "Tümü"],
  ["unread", "Okunmamış"],
  ["waiting", "Yanıt bekliyor"],
] as const;
type Filter = (typeof FILTERS)[number][0];

const format = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("tr-TR", { ...options, timeZone: "Europe/Istanbul" }).format(
    new Date(iso),
  );
const clock = (iso: string) => format(iso, { hour: "2-digit", minute: "2-digit" });
const day = (iso: string) => format(iso, { day: "numeric", month: "long" });
const listTime = (iso: string) =>
  day(iso) === day(new Date().toISOString()) ? clock(iso) : day(iso);
const title = (c: ChatView) => c.name ?? c.ref.split("@")[0]!;

async function post(path: string, body: object = {}) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as { result?: string; message?: string };
}

function Avatar({ chat, large }: { chat: ChatView; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className={large ? "avatar large" : "avatar"}>
      {failed ? (
        title(chat).slice(0, 1).toLocaleUpperCase("tr")
      ) : (
        <img src={`/api/chats/${chat.id}/avatar`} alt="" onError={() => setFailed(true)} />
      )}
    </span>
  );
}

function Details({ chat }: { chat: ChatView }) {
  const [phone, setPhone] = useState<string | null>(null);
  useEffect(() => {
    void fetch(`/api/chats/${chat.id}/info`)
      .then((r) => (r.ok ? (r.json() as Promise<{ phone: string | null }>) : null))
      .then((info) => setPhone(info?.phone ?? null))
      .catch(() => setPhone(null));
  }, [chat.id]);
  const [history, setHistory] = useState<OwnerPeriodView[]>([]);
  useEffect(() => {
    void fetch(`/api/chats/${chat.id}/history`)
      .then((r) => (r.ok ? (r.json() as Promise<OwnerPeriodView[]>) : []))
      .then(setHistory)
      .catch(() => setHistory([]));
  }, [chat.id, chat.owner, chat.count]);
  const when = (iso: string) => `${day(iso)} ${clock(iso)}`;

  return (
    <aside className="details">
      <Avatar chat={chat} large />
      <h2>{title(chat)}</h2>
      <dl>
        <dt>Telefon</dt>
        <dd>{phone ?? "çözülemedi"}</dd>
        <dt>Zoho Lead</dt>
        <dd>
          {chat.lead ?? "bağlı değil"}
          {chat.leadUrl && (
            <a href={chat.leadUrl} target="_blank" rel="noreferrer">
              Zoho'da aç
            </a>
          )}
        </dd>
        {chat.zohoError && <dd className="bad">{chat.zohoError}</dd>}
        <dt>Son mesaj</dt>
        <dd>
          {day(chat.lastAt)} {clock(chat.lastAt)} ·{" "}
          {chat.lastDirection === "in" ? "gelen" : "giden"}
        </dd>
        <dt>Mesaj sayısı</dt>
        <dd>{chat.count}</dd>
        <dt>Sahiplik geçmişi</dt>
        {history.length === 0 && <dd>kayıt yok</dd>}
        {history.map((p, i) => (
          <dd key={i}>
            <b>{p.owner ?? "Sahip kaydından önce"}</b>
            <br />
            <small>
              {p.from ? `${when(p.from)} – ${p.to ? when(p.to) : "şimdi"}` : ""}
              {p.from && <br />}
              {p.inbound} gelen, {p.outbound} giden
              <br />
              {p.lastOutboundAt ? `Son yanıt: ${when(p.lastOutboundAt)}` : "Yanıt yok"}
            </small>
          </dd>
        ))}
      </dl>
    </aside>
  );
}

export function App({
  view = "chats",
  onChats,
}: {
  view?: "chats" | "follow";
  /** Takip ekranından sohbetlere geçiş. */
  onChats?: () => void;
}) {
  const [state, setState] = useState<StateView | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [line, setLine] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const [offline, setOffline] = useState(false);
  const thread = useRef<HTMLDivElement>(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const request = ++latest.current;
    // Arka plandaki sekme sohbeti okunmuş saymaz.
    const params = new URLSearchParams(
      selected && view === "chats" ? { chat: selected, read: document.hidden ? "0" : "1" } : {},
    );
    try {
      const res = await fetch(`/api/state?${params}`);
      if (!res.ok) throw new Error(String(res.status));
      const next = (await res.json()) as StateView;
      // Eski bir yanıt, seçili sohbetin mesajlarının üzerine yazmasın.
      if (request !== latest.current) return;
      setState(next);
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, [selected, view]);

  useEffect(() => {
    void load();
    // Sunucu değişikliği anında bildirir; seyrek sorgu hat durumu ve kopan bağlantı içindir.
    const events = new EventSource("/api/events");
    events.onmessage = () => void load();
    const timer = setInterval(() => void load(), 15_000);
    return () => {
      events.close();
      clearInterval(timer);
    };
  }, [load]);

  const count = state?.messages.length ?? 0;
  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  }, [selected, count, view]);

  const select = (id: string) => {
    setSelected(id);
    setNotice(null);
    setState((s) => s && { ...s, messages: [] });
  };

  const act = async (path: string, body?: object) => {
    try {
      await post(path, body);
    } catch {
      setNotice("İşlem yapılamadı.");
    }
    await load();
  };

  const chats = state?.chats ?? [];
  const current = chats.find((c) => c.id === selected) ?? null;
  const needle = query.toLocaleLowerCase("tr");
  const visible = chats.filter(
    (c) =>
      (!line || c.lineId === line) &&
      (filter !== "unread" || c.unread > 0) &&
      (filter !== "waiting" || c.lastDirection === "in") &&
      [c.name, c.ref, c.lead].some((v) => v?.toLocaleLowerCase("tr").includes(needle)),
  );
  const draft = selected ? (drafts[selected] ?? "") : "";
  const lines = state?.lines ?? [];
  const lineName = (id: string) => lines.find((l) => l.id === id)?.name ?? "";
  const watched = lines.find((l) => l.id === line) ?? null;

  /** Takipten gelindiğinde eski süzgeçler hedefi gizlemesin. */
  const openChats = (lineId: string, next: Filter) => {
    setQuery("");
    setLine(lineId);
    setFilter(next);
    onChats?.();
  };

  const send = async () => {
    if (!current || !draft.trim() || busy) return;
    const chat = current.id;
    setBusy(true);
    try {
      const { result, message } = await post("/api/reply", { chat, text: draft });
      if (result === "sent") setDrafts((d) => ({ ...d, [chat]: "" }));
      setNotice(result === "sent" ? null : (message ?? "Gönderilemedi."));
    } catch {
      setNotice("Sonuç bilinmiyor; tekrar göndermeden önce telefondan kontrol edin.");
    } finally {
      setBusy(false);
      await load();
    }
  };

  /** Alıcı, seçim/kayıt anındaki sohbettir; sonradan başka sohbete geçmek değiştirmez. */
  const sendFile = async (chat: ChatView, file: Blob, name: string) => {
    if (busy || !window.confirm(`"${name}" → ${title(chat)} gönderilsin mi?`)) return;
    setBusy(true);
    try {
      const query = new URLSearchParams({ chat: chat.id, name });
      const res = await fetch(`/api/reply-file?${query}`, {
        method: "POST",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      if (res.status === 413) return setNotice("Dosya 16 MB sınırını aşıyor.");
      if (!res.ok) throw new Error("send");
      const { result, message } = (await res.json()) as { result: string; message?: string };
      setNotice(result === "sent" ? null : (message ?? "Gönderilemedi."));
    } catch {
      setNotice("Sonuç bilinmiyor; tekrar göndermeden önce telefondan kontrol edin.");
    } finally {
      setBusy(false);
      await load();
    }
  };

  const record = async (chat: ChatView) => {
    if (recorder.current) return recorder.current.stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const active = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      active.ondataavailable = (e) => chunks.push(e.data);
      active.onstop = () => {
        recorder.current = null;
        setRecording(false);
        stream.getTracks().forEach((t) => t.stop());
        void sendFile(chat, new Blob(chunks, { type: active.mimeType }), "ses kaydı");
      };
      active.start();
      recorder.current = active;
      setRecording(true);
    } catch {
      setNotice("Mikrofon açılamadı.");
    }
  };

  return (
    <div className="app">
      <header>
        <b className="brand">izgi</b>
        {offline && <span className="pill bad">Panele ulaşılamıyor</span>}
        {lines.map((l) => (
          <span key={l.id} className={l.status === "WORKING" && !offline ? "pill ok" : "pill bad"}>
            {l.name}: {STATUS[l.status] ?? l.status}
          </span>
        ))}
        <button
          className={state?.sending ? "on" : ""}
          onClick={() => void act("/api/sending", { enabled: !state?.sending })}
        >
          Gönderim: {state?.sending ? "açık" : "kapalı"}
        </button>
        {state?.zohoNote && <span className="pill bad">{state.zohoNote}</span>}
        {state?.backfillNote && <span className="pill bad">{state.backfillNote}</span>}
        <span className="muted">Deneme sandbox'ı: gerçek hasta verisi bağlanmaz.</span>
      </header>

      {view === "follow" ? (
        <Follow
          lines={lines}
          chats={chats}
          onChat={(id) => {
            select(id);
            openChats("", "all");
          }}
          onLine={(id) => openChats(id, "waiting")}
        />
      ) : (
        <main>
          <nav>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ad, numara veya Lead ara"
            />
            {lines.length > 1 && (
              <select value={line} onChange={(e) => setLine(e.target.value)}>
                <option value="">Tüm hatlar</option>
                {lines.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            )}
            <div className="filters">
              {FILTERS.map(([key, label]) => (
                <button
                  key={key}
                  className={filter === key ? "on" : ""}
                  onClick={() => setFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            {watched && (
              <p className="watching">
                <span>
                  <b>{watched.name}</b> hattını izliyorsunuz
                </span>
                <button className="link" onClick={() => setLine("")}>
                  Tüm hatlar
                </button>
              </p>
            )}
            <ul>
              {visible.map((c) => (
                <li key={c.id}>
                  <button
                    className={c.id === selected ? "chat sel" : "chat"}
                    onClick={() => select(c.id)}
                  >
                    <Avatar chat={c} />
                    <span className="chat-body">
                      <span className="row">
                        <b>{title(c)}</b>
                        <small>{listTime(c.lastAt)}</small>
                      </span>
                      <span className="row">
                        <span className="preview">
                          {c.lastDirection === "out" ? "Siz: " : ""}
                          {c.preview ?? "[medya]"}
                        </span>
                        {c.waitingSince && <Wait since={c.waitingSince} />}
                        {c.unread > 0 && <span className="badge">{c.unread}</span>}
                      </span>
                      {c.zohoError ? (
                        <small className="bad">{c.zohoError}</small>
                      ) : (
                        <small className={c.lead ? "ok" : ""}>
                          {c.lead ? `Lead: ${c.lead}` : "Zoho bağı yok"}
                          {c.owner ? ` · Sahip: ${c.owner}` : ""}
                          {lines.length > 1 ? ` · Hat: ${lineName(c.lineId)}` : ""}
                        </small>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {visible.length === 0 && <p className="muted pad">Sohbet yok.</p>}
          </nav>

          <section>
            {current ? (
              <>
                <div className="title">
                  <Avatar key={current.id} chat={current} />
                  <b>{title(current)}</b>
                  {current.owner && <small className="muted">Sahip: {current.owner}</small>}
                </div>
                <div className="thread" ref={thread}>
                  {state?.messages.map((m, i) => (
                    <div key={i} className="item">
                      {day(m.sentAt) !== day(state.messages[i - 1]?.sentAt ?? "1970-01-01") && (
                        <div className="day">{day(m.sentAt)}</div>
                      )}
                      <div className={m.direction === "out" ? "msg out" : "msg"}>
                        {m.type === "media" && <Media message={m} />}
                        {m.text && <span className="text">{m.text}</span>}
                        <small>
                          {clock(m.sentAt)}
                          {m.direction === "out" && m.delivery && (
                            <span className={`tick ${m.delivery}`} title={TICKS[m.delivery][1]}>
                              {TICKS[m.delivery][0]}
                            </span>
                          )}
                        </small>
                      </div>
                    </div>
                  ))}
                </div>
                {notice && <p className="notice">{notice}</p>}
                <div className="compose">
                  <label className={state?.sending && !busy ? "attach" : "attach off"}>
                    Dosya
                    <input
                      type="file"
                      hidden
                      disabled={!state?.sending || busy}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (file) void sendFile(current, file, file.name);
                      }}
                    />
                  </label>
                  <button
                    className={recording ? "on" : ""}
                    disabled={!recording && (!state?.sending || busy)}
                    onClick={() => void record(current)}
                  >
                    {recording ? "Kaydı bitir" : "Ses kaydet"}
                  </button>
                  <textarea
                    rows={2}
                    maxLength={2000}
                    value={draft}
                    disabled={!state?.sending}
                    placeholder={
                      state?.sending
                        ? "Yanıt yazın (Enter: gönder, Shift+Enter: satır)"
                        : "Yanıt için üstten gönderimi açın"
                    }
                    onChange={(e) => setDrafts((d) => ({ ...d, [current.id]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
                      e.preventDefault();
                      // Basılı tutulan tuş ikinci gönderim üretmesin.
                      if (!e.repeat) void send();
                    }}
                  />
                  <button
                    disabled={!state?.sending || busy || !draft.trim()}
                    onClick={() => void send()}
                  >
                    Gönder
                  </button>
                </div>
              </>
            ) : (
              <p className="muted pad">Soldan bir sohbet seçin.</p>
            )}
          </section>

          {current && <Details key={current.id} chat={current} />}
        </main>
      )}
    </div>
  );
}
