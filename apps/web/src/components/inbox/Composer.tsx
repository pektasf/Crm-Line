import { useEffect, useRef, useState } from "react";

import {
  AGENT_SEND_OFF,
  canSubmit,
  COMPOSER_EVENT,
  createDraftStore,
  DEFAULT_MODE,
  isComposerRequest,
  isSubmitKey,
  modeAnnouncement,
  modeCopy,
  MODES,
  NOTE_BLOCKED,
  NOTE_MAX,
  REPLY_MAX,
  type ComposerMode,
  type NoteVisibility,
} from "../../domain/composer-mode";
import { chatTitle } from "../../domain/inbox";
import { slashQuery } from "../../domain/tags";
import { api, type CannedView, type ChatView, type Outcome } from "../../services/api";
import { Icon } from "../ui/Icon";
import { CannedPicker } from "./CannedPicker";

const UNKNOWN = "Sonuç bilinmiyor; tekrar göndermeden önce telefondan kontrol edin.";

/** Taslaklar sohbet başına, mod başına yalnız bellekte (sayfa yenilenince silinir). */
const drafts = createDraftStore();

/** Eski sürümün sessionStorage yanıt taslağı bir kez belleğe taşınır ve silinir. */
function migrateDraft(chatId: string) {
  try {
    const key = `taslak-${chatId}`;
    const old = sessionStorage.getItem(key);
    if (old && !drafts.get(chatId).reply) drafts.set(chatId, "reply", old);
    sessionStorage.removeItem(key);
  } catch {
    // Depolama kapalı: taşınacak taslak yok.
  }
}

/**
 * Yazma kutusu (tasarım v3 dilim 4): tonlu kap içinde üstte iki sekme (mod anahtarı), ortada metin,
 * altta kitle metni + hat adı + birincil düğme. İç not varsayılandır (ekip içi, müşteriye gitmez;
 * yöneticide sekme adı "Temsilciye fısıltı"); "Müşteriye yaz" WhatsApp'tan müşteriye gider.
 * Bileşen sohbet başına kurulur (Conversation key), yani sohbet değişince Not'a dönülür. Yönetici
 * yanıt için yine "Müdahale et" der (K37); sunucudaki gönderim kapısı yalnız müdahale sürerken
 * açıktır.
 */
export function Composer({
  chat,
  sending,
  offline,
  reload,
  isAdmin,
  lineName,
}: {
  /** Danışmanda "Müdahale et" adımı yoktur; kendi sohbetinde doğrudan yazar (ADR-021). */
  isAdmin: boolean;
  /** Sohbetin hattının adı (yanıt sekmesinin altında; hat telefonu gösterilmez). */
  lineName: string;
  chat: ChatView;
  sending: boolean;
  offline: boolean;
  reload: () => Promise<void>;
}) {
  const [mode, setMode] = useState<ComposerMode>(DEFAULT_MODE);
  const [text, setText] = useState(() => {
    migrateDraft(chat.id);
    return drafts.get(chat.id);
  });
  const [announce, setAnnounce] = useState("");
  const [visibility, setVisibility] = useState<NoteVisibility>("team");
  const [canWrite, setCanWrite] = useState(true);
  const [active, setActive] = useState(!isAdmin);
  const [notice, setNotice] = useState<string | null>(null);
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [picker, setPicker] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const first = useRef<CannedView | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const engageBtn = useRef<HTMLButtonElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const engaged = useRef(false);
  const focusAfter = useRef(false);

  const draft = text[mode];
  const role = isAdmin ? "admin" : "agent";
  const copy = modeCopy(mode, visibility, role);

  // Not yazma yetkisi sunucudan (şimdiki sahip + yönetici; sahip yoksa hat danışmanı).
  useEffect(() => {
    let live = true;
    api.notes(chat.id).then(
      (v) => live && setCanWrite(v.canWrite),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [chat.id]);

  const write = (value: string) => {
    if (mode === "reply" && slashQuery(value) === null) setDismissed(false);
    setText(drafts.set(chat.id, mode, value));
  };

  /** Mod değişimi: duyurulur; istenirse metin kutusuna (yanıtta müdahale yoksa düğmeye) odak. */
  const switchMode = (next: ComposerMode, focus = true) => {
    if (next !== mode) {
      setMode(next);
      setNotice(null);
      setSaved("");
      setPicker(false);
      setAnnounce(modeAnnouncement(next, visibility));
    }
    focusAfter.current = focus;
  };

  useEffect(() => {
    if (!focusAfter.current) return;
    focusAfter.current = false;
    if (box.current) box.current.focus();
    else engageBtn.current?.focus();
  });

  /** Hazır yanıt yalnız kutuya konur; gönderim elle (K16). */
  const insert = (body: string) => {
    write(body);
    setPicker(false);
    setDismissed(true);
    box.current?.focus();
  };

  /** Süren ses kaydı gönderilmeden atılır. */
  const discard = () => {
    const media = recorder.current;
    if (!media) return;
    recorder.current = null;
    media.onstop = null;
    media.stream.getTracks().forEach((t) => t.stop());
  };

  // Sohbetten çıkınca gönderim kapanır.
  useEffect(
    () => () => {
      discard();
      if (engaged.current) void api.setSending(false);
    },
    [],
  );

  // Kısayol (N, R, /) ve komut paleti isteği.
  const request = useRef<(r: unknown) => void>(() => undefined);
  request.current = (r) => {
    if (!isComposerRequest(r)) return;
    if (r === "canned") {
      switchMode("reply");
      if (active) setPicker(true);
      return;
    }
    switchMode(r);
  };
  useEffect(() => {
    const on = (e: Event) => request.current((e as CustomEvent<unknown>).detail);
    window.addEventListener(COMPOSER_EVENT, on);
    return () => window.removeEventListener(COMPOSER_EVENT, on);
  }, []);

  const intervene = async (on: boolean) => {
    engaged.current = on;
    setActive(on);
    setNotice(null);
    if (on) focusAfter.current = true;
    else {
      discard();
      setRecording(false);
    }
    const res = await api.setSending(on).catch(() => null);
    if (!res?.ok) setNotice("Gönderim ayarı değiştirilemedi.");
    await reload();
  };

  const run = async (task: () => Promise<Outcome>, onSent?: () => void) => {
    if (busy) return;
    setBusy(true);
    try {
      const { result, message } = await task();
      if (result === "sent") onSent?.();
      setNotice(result === "sent" ? null : (message ?? "Gönderilemedi."));
    } catch {
      setNotice(UNKNOWN);
    } finally {
      setBusy(false);
      await reload();
    }
  };

  const ready = canSubmit({
    mode,
    text: draft,
    busy,
    offline,
    canWriteNote: canWrite,
    engaged: active,
    sending,
  });

  const saveNote = async () => {
    if (!ready) return;
    setBusy(true);
    setNotice(null);
    setSaved("");
    const res = await api.addNote(chat.id, draft, visibility).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setNotice(res?.message ?? "Not kaydedilemedi.");
      return;
    }
    write("");
    setSaved("Not kaydedildi.");
  };

  const send = () => {
    if (!ready) return;
    void run(
      () => api.reply(chat.id, draft),
      () => write(""),
    );
  };

  const submit = () => (mode === "note" ? void saveNote() : send());

  /** Alıcı bu bileşenin sohbetidir; başka sohbete geçmek değiştirmez. */
  const sendFile = (file: Blob, name: string) => {
    if (!window.confirm(`"${name}" → ${chatTitle(chat)} gönderilsin mi?`)) return;
    void run(() => api.replyFile(chat.id, file, name));
  };

  const record = async () => {
    if (recorder.current) return recorder.current.stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const media = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      media.ondataavailable = (e) => chunks.push(e.data);
      media.onstop = () => {
        recorder.current = null;
        setRecording(false);
        stream.getTracks().forEach((t) => t.stop());
        sendFile(new Blob(chunks, { type: media.mimeType }), "ses kaydı");
      };
      media.start();
      recorder.current = media;
      setRecording(true);
    } catch {
      setNotice("Mikrofon açılamadı.");
    }
  };

  const reply = mode === "reply";
  const closed = !sending || busy || offline;
  const slash = reply ? slashQuery(draft) : null;
  const pickerOpen = reply && active && (picker || (slash !== null && !dismissed));
  const max = reply ? REPLY_MAX : NOTE_MAX;
  const writable = reply ? active : canWrite;

  return (
    <footer className={`composer composer--${mode}`} aria-label="Yazma kutusu">
      <div className={`composer__box composer__box--${mode}`}>
        <div className="modebar">
          <div className="segmented" role="group" aria-label="Yazma modu">
            {MODES.map((m) => {
              const c = modeCopy(m, visibility, role);
              return (
                <button
                  key={m}
                  type="button"
                  className={`segmented__btn segmented__btn--${m}`}
                  aria-pressed={mode === m}
                  onClick={() => switchMode(m)}
                >
                  <Icon name={c.icon} />
                  {c.label}
                  <kbd className="segmented__key" aria-hidden="true">
                    {m === "note" ? "N" : "R"}
                  </kbd>
                </button>
              );
            })}
          </div>
          {reply && active && isAdmin && (
            <button
              type="button"
              className="link modebar__end"
              onClick={() => void intervene(false)}
            >
              İzlemeye dön
            </button>
          )}
        </div>
        <p className="sr-only" aria-live="polite">
          {announce}
        </p>
        <p className="sr-only" role="status">
          {saved}
        </p>

        {/* Boşken yer kaplamaz (.alert:empty) ama canlı bölge hep DOM'da. */}
        <p className="alert" role="alert">
          {notice}
        </p>

        {reply && !active ? (
          <div className="composer__idle">
            <span className="muted">
              <Icon name="shield" /> İzleme modu: danışman telefonundan yazar. Müşteriye yazmak için
              müdahale edin.
            </span>
            <button
              ref={engageBtn}
              type="button"
              className="btn"
              disabled={offline}
              onClick={() => void intervene(true)}
            >
              Müdahale et
            </button>
          </div>
        ) : (
          <>
            {reply && isAdmin && (
              <p className="composer__bar">
                <b>Müdahale modu.</b> Mesaj karşı tarafa bu hattın numarasından gider.
              </p>
            )}
            {reply && !sending && !busy && isAdmin && (
              <p className="alert" role="alert">
                Gönderim kapalı.{" "}
                <button type="button" className="link" onClick={() => void intervene(true)}>
                  Yeniden aç
                </button>
              </p>
            )}
            {reply && !sending && !busy && !isAdmin && (
              <p className="alert" role="alert">
                {AGENT_SEND_OFF}
              </p>
            )}
            {!reply && !canWrite && (
              <p className="muted" role="note">
                {NOTE_BLOCKED}
              </p>
            )}
            {pickerOpen && (
              <CannedPicker
                query={slash ?? ""}
                isAdmin={isAdmin}
                highlighted={(c) => (first.current = c)}
                onPick={insert}
                onClose={() => {
                  setPicker(false);
                  setDismissed(true);
                }}
              />
            )}
            <textarea
              ref={box}
              className={`composer__input composer__input--${mode}`}
              rows={2}
              maxLength={max}
              value={draft}
              disabled={!writable}
              aria-label={
                reply ? "Müşteriye yaz (WhatsApp'tan gider)" : "İç not (müşteriye gitmez)"
              }
              placeholder={copy.placeholder}
              onChange={(e) => write(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && pickerOpen) {
                  setPicker(false);
                  setDismissed(true);
                  return;
                }
                // "/" ile açılan seçicide Enter ilk eşleşmeyi kutuya koyar; hiçbir şey göndermez.
                if (
                  e.key === "Enter" &&
                  slash !== null &&
                  pickerOpen &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  if (first.current) insert(first.current.body);
                  return;
                }
                const key = {
                  key: e.key,
                  ctrlKey: e.ctrlKey,
                  metaKey: e.metaKey,
                  shiftKey: e.shiftKey,
                  altKey: e.altKey,
                  isComposing: e.nativeEvent.isComposing,
                  repeat: e.repeat,
                };
                if (!isSubmitKey(mode, key)) {
                  // Yanıtta Enter (gönderilemese de) satır eklemez; eski davranış.
                  if (reply && e.key === "Enter" && !e.shiftKey && !key.isComposing) {
                    e.preventDefault();
                  }
                  return;
                }
                e.preventDefault();
                submit();
              }}
            />
            <div className="composer__foot">
              <span className={`composer__scope composer__scope--${copy.tone}`}>
                <Icon name={reply ? "send" : "lock"} />
                {copy.audience}
                {reply && <span className="composer__line">· Hat: {lineName}</span>}
              </span>
              <div className="composer__actions">
                {reply && (
                  <>
                    <label className="iconbtn" title="Dosya gönder" aria-disabled={closed}>
                      <Icon name="paperclip" />
                      <input
                        type="file"
                        className="sr-only"
                        aria-label="Dosya gönder"
                        disabled={closed}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (file) sendFile(file, file.name);
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      className={recording ? "iconbtn iconbtn--rec" : "iconbtn"}
                      title={recording ? "Kaydı bitir ve gönder" : "Ses kaydet"}
                      aria-label={recording ? "Kaydı bitir ve gönder" : "Ses kaydet"}
                      disabled={!recording && closed}
                      onClick={() => void record()}
                    >
                      <Icon name="mic" />
                    </button>
                    <button
                      type="button"
                      className="iconbtn"
                      title="Hazır yanıt (veya / yazın)"
                      aria-label="Hazır yanıt seç"
                      aria-pressed={pickerOpen}
                      onClick={() => setPicker(!picker)}
                    >
                      <Icon name="note" />
                    </button>
                  </>
                )}
                {!reply && isAdmin && (
                  <select
                    value={visibility}
                    disabled={!canWrite}
                    aria-label="Not görünürlüğü"
                    onChange={(e) => {
                      const next = e.target.value === "admin" ? "admin" : "team";
                      setVisibility(next);
                      setAnnounce(modeAnnouncement("note", next));
                    }}
                  >
                    <option value="team">Ekip görür</option>
                    <option value="admin">Yalnız yönetici</option>
                  </select>
                )}
                <span className="muted small composer__count" aria-hidden="true">
                  {draft.length}/{max}
                </span>
                <button
                  type="button"
                  className={reply ? "btn btn--primary" : "btn btn--note"}
                  disabled={!ready}
                  onClick={submit}
                >
                  <Icon name={reply ? "whatsapp" : "lock"} /> {copy.action}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </footer>
  );
}
