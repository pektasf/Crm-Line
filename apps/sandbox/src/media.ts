import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { link, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const MAX_MEDIA_BYTES = 25 * 1024 * 1024;
/** Klasörün toplam sınırı: dolunca yeni medya alınmaz, mesaj yine kaydedilir. */
export const MEDIA_QUOTA_BYTES = 1024 * 1024 * 1024;

const EXTENSIONS: Record<string, string> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
};

/** Gönderen uzantıyı seçemez: kontrol/yön karakterleri atılır, uzantı türden eklenir. */
export function downloadName(name: string | null, mime: string): string {
  const ext = EXTENSIONS[mime] ?? "bin";
  const base = (name ?? "").replace(/[\p{Cc}\p{Cf}/\\:*?"<>|]/gu, "").trim();
  const stem = base.toLowerCase().endsWith(`.${ext}`) ? base.slice(0, -ext.length - 1) : base;
  return `${stem.slice(0, 100) || "belge"}.${ext}`;
}

/** İzinli türler (T-19). HTML, SVG ve çalıştırılabilir hiçbir tür yoktur. */
const KINDS: Record<string, "image" | "audio" | "video" | "file"> = {
  "image/jpeg": "image",
  "image/png": "image",
  "image/webp": "image",
  "image/gif": "image",
  "audio/ogg": "audio",
  "audio/mpeg": "audio",
  "audio/mp4": "audio",
  "audio/aac": "audio",
  "audio/amr": "audio",
  "video/mp4": "video",
  "video/3gpp": "video",
  "application/pdf": "file",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "file",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "file",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "file",
};

export const mediaKind = (mime: string) => (Object.hasOwn(KINDS, mime) ? KINDS[mime]! : null);

const ascii = (data: Buffer, text: string, at = 0) =>
  data.subarray(at, at + text.length).toString("latin1") === text;
const starts = (data: Buffer, ...bytes: number[]) => bytes.every((b, i) => data[i] === b);
const zip = (d: Buffer) => starts(d, 0x50, 0x4b, 0x03, 0x04);
const mp4 = (d: Buffer) => ascii(d, "ftyp", 4);
/** MPEG veya AAC (ADTS) çerçeve başı, ya da ID3 etiketi. */
const mpeg = (d: Buffer) => ascii(d, "ID3") || (d[0] === 0xff && (d[1]! & 0xe0) === 0xe0);

const SIGNATURES: Record<string, (data: Buffer) => boolean> = {
  "image/jpeg": (d) => starts(d, 0xff, 0xd8, 0xff),
  "image/png": (d) => starts(d, 0x89, 0x50, 0x4e, 0x47),
  "image/webp": (d) => ascii(d, "RIFF") && ascii(d, "WEBP", 8),
  "image/gif": (d) => ascii(d, "GIF8"),
  "audio/ogg": (d) => ascii(d, "OggS"),
  "audio/mpeg": mpeg,
  "audio/mp4": mp4,
  "audio/aac": (d) => mpeg(d) || ascii(d, "ADIF"),
  "audio/amr": (d) => ascii(d, "#!AMR"),
  "audio/webm": (d) => starts(d, 0x1a, 0x45, 0xdf, 0xa3),
  "video/mp4": mp4,
  "video/3gpp": mp4,
  // PDF başlığı ilk 1024 bayt içinde olabilir.
  "application/pdf": (d) => d.subarray(0, 1024).includes("%PDF-"),
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": zip,
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": zip,
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": zip,
};

/** Dosyanın ilk baytları beyan edilen türe uyuyor mu. */
export const matchesContent = (mime: string, data: Buffer) =>
  Object.hasOwn(SIGNATURES, mime) && SIGNATURES[mime]!(data);

export interface MediaSource {
  url: string | null;
  mimetype: string | null;
  filename: string | null;
}

export interface StoredMedia {
  key: string;
  mime: string;
  size: number;
  sha256: string;
}

export interface MediaStore {
  /** İndirip şifreli saklar. Alınamaz veya izinsizse null: mesaj yine kaydedilir. */
  fetch(messageId: string, source: MediaSource): Promise<StoredMedia | null>;
  read(key: string): Promise<Buffer>;
}

/** Yanıtı sınırı aşmadan okur; aşarsa null. */
async function readLimited(res: Response): Promise<Buffer | null> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body ?? []) {
    size += chunk.length;
    if (size > MAX_MEDIA_BYTES) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function createMediaStore(options: {
  dir: string;
  key: Buffer;
  wahaBase: string;
  apiKey: string;
  logError: (context: string, code: string) => void;
  fetchFn?: typeof fetch;
  quotaBytes?: number;
}): MediaStore {
  const fetchFn = options.fetchFn ?? fetch;
  const path = (key: string) => {
    if (!/^[0-9a-f]{64}$/.test(key)) throw new Error("bad_media_key");
    return join(options.dir, `${key}.bin`);
  };

  async function used(): Promise<number> {
    const files = await readdir(options.dir).catch(() => [] as string[]);
    const sizes = await Promise.all(
      files.map((f) => stat(join(options.dir, f)).then((s) => s.size)),
    );
    return sizes.reduce((a, b) => a + b, 0);
  }

  async function download(messageId: string, source: MediaSource): Promise<StoredMedia | null> {
    const mime = source.mimetype?.split(";")[0]!.trim().toLowerCase() ?? "";
    if (!source.url || !mediaKind(mime)) return null;
    // Yalnızca yol alınır, kendi WAHA adresimize istenir: API anahtarı başka yere gitmez.
    const { pathname } = new URL(source.url, options.wahaBase);
    if (!pathname.startsWith("/api/files/")) return null;
    const res = await fetchFn(`${options.wahaBase}${pathname}`, {
      headers: { "X-Api-Key": options.apiKey },
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return null;
    const data = await readLimited(res);
    if (!data || !matchesContent(mime, data)) return null;
    if ((await used()) + data.length > (options.quotaBytes ?? MEDIA_QUOTA_BYTES)) {
      options.logError("medya", "kota_dolu");
      return null;
    }

    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", options.key, iv);
    const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
    // Ad mesaj kimliğinden türer: tekrar gelen olay ikinci dosya üretmez.
    const key = createHash("sha256").update(messageId).digest("hex");
    await mkdir(options.dir, { recursive: true });
    // Geçici dosyaya yazıp bağlanır: eşzamanlı tekrar, var olan dosyayı bozmaz.
    const temp = join(options.dir, `${key}.${randomBytes(6).toString("hex")}.tmp`);
    await writeFile(temp, Buffer.concat([iv, cipher.getAuthTag(), encrypted]));
    try {
      await link(temp, path(key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    } finally {
      await rm(temp, { force: true });
    }
    return {
      key,
      mime,
      size: data.length,
      sha256: createHash("sha256").update(data).digest("hex"),
    };
  }

  return {
    async fetch(messageId, source) {
      try {
        return await download(messageId, source);
      } catch (error) {
        options.logError("medya", (error as Error).name);
        return null;
      }
    },
    async read(key) {
      const file = await readFile(path(key));
      const decipher = createDecipheriv("aes-256-gcm", options.key, file.subarray(0, 12), {
        authTagLength: 16,
      });
      decipher.setAuthTag(file.subarray(12, 28));
      return Buffer.concat([decipher.update(file.subarray(28)), decipher.final()]);
    },
  };
}
