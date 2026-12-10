import { useEffect, useRef, useState } from "react";

import { chatTitle } from "../../domain/inbox";
import { slashQuery } from "../../domain/tags";
import { api, type CannedView, type ChatView, type Outcome } from "../../services/api";
import { Icon } from "../ui/Icon";
import { CannedPicker } from "./CannedPicker";

const UNKNOWN = "Sonuç bilinmiyor; tekrar göndermeden önce telefondan kontrol edin.";

/**
 * Yönetici varsayılan olarak yalnız izler; yazmak için "Müdahale et" gerekir (K37).
 * Sunucudaki gönderim kapısı yalnız müdahale sürerken açıktır.
 */
export function Composer({
  chat,
  sending,
  offline,
  reload,
}: {
  chat: ChatView;
  sending: boolean;
  offline: boolean;
  reload: () => Promise<void>;
}) {
  const [active, setActive] = useState(false);
  const [draft, setDraft] = useState(() => sessionStorage.getItem(`taslak-${chat.id}`) ?? "");
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [picker, setPicker] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const first = useRef<CannedView | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const engaged = useRef(false);

  const write = (value: string) => {
    if (slashQuery(value) === null) setDismissed(false);
    setDraft(value);
    sessionStorage.setItem(`taslak-${chat.id}`, value);
  };

  /** Hazır yanıt yalnız kutuya konur; gönderim elle (K16). */
  const insert = (text: string) => {
    write(text);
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

  const intervene = async (on: boolean) => {
    engaged.current = on;
    setActive(on);
    setNotice(null);
    if (!on) {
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

  const send = () => {
    if (!draft.trim()) return;
    void run(
      () => api.reply(chat.id, draft),
      () => write(""),
    );
  };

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

  if (!active) {
    return (
      <footer className="composer composer--idle">
        <span className="muted">
          <Icon name="shield" /> İzleme modu: danışman telefonundan yazar.
        </span>
        <button
          type="button"
          className="btn"
          disabled={offline}
          onClick={() => void intervene(true)}
        >
          Müdahale et
        </button>
      </footer>
    );
  }

  const closed = !sending || busy || offline;
  const slash = slashQuery(draft);
  const pickerOpen = picker || (slash !== null && !dismissed);
  return (
    <footer className="composer composer--active">
      <div className="composer__bar">
        <span>
          <b>Müdahale modu.</b> Mesaj karşı tarafa bu hattın numarasından gider.
        </span>
        <button type="button" className="link" onClick={() => void intervene(false)}>
          İzlemeye dön
        </button>
      </div>
      {notice && (
        <p className="alert" role="alert">
          {notice}
        </p>
      )}
      {!sending && !busy && (
        <p className="alert" role="alert">
          Gönderim kapalı.{" "}
          <button type="button" className="link" onClick={() => void intervene(true)}>
            Yeniden aç
          </button>
        </p>
      )}
      {pickerOpen && (
        <CannedPicker
          query={slash ?? ""}
          // Gelen kutusu yalnız yöneticiye açıktır.
          isAdmin
          highlighted={(c) => (first.current = c)}
          onPick={insert}
          onClose={() => {
            setPicker(false);
            setDismissed(true);
          }}
        />
      )}
      <div className="composer__row">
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
        <textarea
          ref={box}
          rows={2}
          maxLength={2000}
          value={draft}
          autoFocus
          aria-label="Yanıt"
          placeholder="Yanıt yazın (Enter: gönder, Shift+Enter: satır)"
          onChange={(e) => write(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && pickerOpen) {
              setPicker(false);
              setDismissed(true);
              return;
            }
            // "/" ile açılan seçicide Enter ilk eşleşmeyi kutuya koyar; hiçbir şey göndermez.
            if (e.key === "Enter" && slash !== null && pickerOpen && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (first.current) insert(first.current.body);
              return;
            }
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            // Basılı tutulan tuş ikinci gönderim üretmesin.
            if (!e.repeat && !closed) send();
          }}
        />
        <button
          type="button"
          className="btn btn--primary"
          disabled={closed || !draft.trim()}
          onClick={send}
        >
          <Icon name="send" /> Gönder
        </button>
      </div>
    </footer>
  );
}
