import { HISTORY_PAGE } from "./backfill.js";
import type { OutgoingFile } from "./outgoing.js";
import { SESSION_NAME } from "./waha-event.js";

/** Panelin gördüğü bağlantı durumu. `UNREACHABLE` ve `NONE` açıkça gösterilir. */
export interface Picture {
  type: string;
  data: Buffer;
}

export interface WahaClient {
  /** Profil fotoğrafı; yoksa veya alınamazsa null. */
  avatar(chatRef: string): Promise<Picture | null>;
  status(): Promise<string>;
  qr(): Promise<Buffer | null>;
  connect(): Promise<void>;
  logout(): Promise<void>;
  /** Tek mesaj. Yalnızca gönderim kapısından (sender.ts) çağrılır. */
  sendText(chatRef: string, text: string): Promise<void>;
  /** Dosya/ses. Yalnızca gönderim kapısından çağrılır. */
  sendMedia(chatRef: string, file: OutgoingFile): Promise<void>;
  /** Sohbet kimliğinden "+<numara>"; çözülemezse null. */
  phoneOf(chatRef: string): Promise<string | null>;
  /** Depodaki birebir ve diğer mesajlar (medyasız), verilen andan (sn) itibaren. */
  history(sinceSeconds: number, offset: number): Promise<unknown[]>;
  /** Tek mesaj, medyası indirilmiş olarak. */
  messageWithMedia(chatRef: string, messageId: string): Promise<unknown>;
  /** Kimliğin diğer biçimi (@lid ↔ @c.us); bilinmiyorsa null. */
  otherRef(chatRef: string): Promise<string | null>;
}

/**
 * Oturum yönetimi ve tek metin gönderimi (docs/how-to/send-messages, 2026-12-08).
 */
export function createWahaClient(
  baseUrl: string,
  apiKey: string,
  fetchFn: typeof fetch = fetch,
  sessionName: string = SESSION_NAME,
): WahaClient {
  const call = (method: string, path: string, body?: unknown) =>
    fetchFn(`${baseUrl}${path}`, {
      method,
      headers: {
        "X-Api-Key": apiKey,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(30_000),
    });
  const ensureOk = (res: Response) => {
    if (!res.ok) throw new Error(`waha_http_${res.status}`);
  };
  const session = `/api/sessions/${sessionName}`;

  async function status(): Promise<string> {
    try {
      const res = await call("GET", session);
      if (res.status === 404) return "NONE";
      if (!res.ok) return `ERROR_${res.status}`;
      const body = (await res.json()) as { status?: unknown };
      return typeof body.status === "string" ? body.status : "ERROR";
    } catch {
      return "UNREACHABLE";
    }
  }

  // WAHA 24 saat önbellekler; sık yenileme sınır hatası verir (docs/how-to/contacts).
  const pictures = new Map<string, { at: number; picture: Picture | null }>();

  async function fetchPicture(chatRef: string): Promise<Picture | null> {
    const query = new URLSearchParams({ contactId: chatRef, session: sessionName });
    const res = await call("GET", `/api/contacts/profile-picture?${query}`);
    if (!res.ok) return null;
    const { profilePictureURL } = (await res.json()) as { profilePictureURL?: unknown };
    if (typeof profilePictureURL !== "string") return null;
    const url = new URL(profilePictureURL);
    // Yalnızca WhatsApp medya sunucusu: başka adrese (iç ağ dahil) istek atılmaz.
    if (url.protocol !== "https:" || !url.hostname.endsWith(".whatsapp.net")) return null;
    const image = await fetchFn(url, { redirect: "error", signal: AbortSignal.timeout(10_000) });
    const type = image.headers.get("content-type") ?? "";
    if (!image.ok || !/^image\/(jpeg|png|webp)$/.test(type)) return null;
    const data = Buffer.from(await image.arrayBuffer());
    return data.length <= 1_000_000 ? { type, data } : null;
  }

  return {
    async avatar(chatRef) {
      const cached = pictures.get(chatRef);
      if (cached && Date.now() - cached.at < 3_600_000) return cached.picture;
      const picture = await fetchPicture(chatRef).catch(() => null);
      pictures.set(chatRef, { at: Date.now(), picture });
      return picture;
    },
    status,
    async qr() {
      const res = await call("GET", `/api/${sessionName}/auth/qr`);
      return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
    },
    // docs/how-to/chats (2026-12-08): "all" yalnızca NOWEB ve GOWS'ta.
    async history(sinceSeconds, offset) {
      const query = new URLSearchParams({
        "filter.timestamp.gte": String(sinceSeconds),
        limit: String(HISTORY_PAGE),
        offset: String(offset),
        downloadMedia: "false",
      });
      const res = await call("GET", `/api/${sessionName}/chats/all/messages?${query}`);
      ensureOk(res);
      const body: unknown = await res.json();
      if (!Array.isArray(body)) throw new Error("waha_bad_history");
      return body;
    },
    async messageWithMedia(chatRef, messageId) {
      const path = `/api/${sessionName}/chats/${encodeURIComponent(chatRef)}/messages/`;
      const res = await call("GET", `${path}${encodeURIComponent(messageId)}?downloadMedia=true`);
      ensureOk(res);
      return res.json();
    },
    async otherRef(chatRef) {
      const lid = chatRef.endsWith("@lid");
      const key = lid ? chatRef : `pn/${chatRef.split("@")[0]}`;
      const path = `/api/${sessionName}/lids/${lid ? encodeURIComponent(key) : key}`;
      const res = await call("GET", path);
      if (!res.ok) return null;
      const body = (await res.json()) as { pn?: unknown; lid?: unknown };
      const other = lid ? body.pn : body.lid;
      return typeof other === "string" && /^[0-9]+@(c\.us|lid)$/.test(other) ? other : null;
    },
    async phoneOf(chatRef) {
      const toPhone = (ref: unknown) => {
        const digits = typeof ref === "string" ? /^([0-9]{8,15})@c\.us$/.exec(ref)?.[1] : null;
        return digits ? `+${digits}` : null;
      };
      if (!chatRef.endsWith("@lid")) return toPhone(chatRef);
      // Gizli kimlik: belgeye göre depo ister; depo kapalıyken çoğunlukla null döner.
      const res = await call("GET", `/api/${sessionName}/lids/${encodeURIComponent(chatRef)}`);
      if (!res.ok) return null;
      return toPhone(((await res.json()) as { pn?: unknown }).pn);
    },
    async connect() {
      const current = await status();
      if (current === "FAILED") return ensureOk(await call("POST", `${session}/restart`));
      const config = {
        ignore: { status: true, groups: true, channels: true, broadcast: true },
        // Telefon bildirimleri kesilmesin. Depo, @lid → numara çevirisi için açık (ürün sahibi,
        // 2026-12-08, seçenek A). Geçmiş WAHA diskinde kalır, panele düşmez; tam geçmiş kapalı.
        noweb: { markOnline: false, store: { enabled: true, fullSync: false } },
      };
      if (current === "NONE") {
        ensureOk(await call("POST", "/api/sessions", { name: sessionName, config }));
      } else if (current === "STOPPED") {
        // Depo ayarı yalnızca QR okutulmadan önce değiştirilir.
        ensureOk(await call("PUT", session, { name: sessionName, config }));
      }
      // Oluşturmak oturumu başlatmıyor (2026.11.1 ile denendi); start tekrarlanabilir.
      ensureOk(await call("POST", `${session}/start`));
    },
    async sendText(chatRef, text) {
      ensureOk(
        await call("POST", "/api/sendText", { session: sessionName, chatId: chatRef, text }),
      );
    },
    // docs/how-to/send-messages (2026-12-08). Ses OGG/Opus ister: convert WAHA'ya yaptırır.
    async sendMedia(chatRef, file) {
      const endpoint = {
        image: "sendImage",
        voice: "sendVoice",
        video: "sendVideo",
        file: "sendFile",
      };
      const { kind, mimetype, filename, data } = file;
      ensureOk(
        await call("POST", `/api/${endpoint[kind]}`, {
          session: sessionName,
          chatId: chatRef,
          file: { mimetype, filename, data: data.toString("base64") },
          ...(kind === "voice" ? { convert: true } : {}),
          ...(kind === "video" ? { convert: false } : {}),
        }),
      );
    },
    async logout() {
      // Çıkış başarısız olsa da oturum durdurulur: hat mesaj almayı sürdürmesin.
      try {
        ensureOk(await call("POST", `${session}/logout`));
      } finally {
        ensureOk(await call("POST", `${session}/stop`));
      }
    },
  };
}
