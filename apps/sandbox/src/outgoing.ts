import { downloadName, matchesContent, mediaKind } from "./media.js";

export const MAX_SEND_BYTES = 16 * 1024 * 1024;

export interface OutgoingFile {
  kind: "image" | "voice" | "video" | "file";
  mimetype: string;
  filename: string;
  data: Buffer;
}

/** Gönderilebilecek dosya; izinsiz tür, boş veya büyük dosyada null. */
export function outgoingFile(
  contentType: string,
  name: string | null,
  data: Buffer,
): OutgoingFile | null {
  const mimetype = contentType.split(";")[0]!.trim().toLowerCase();
  if (data.length === 0 || data.length > MAX_SEND_BYTES) return null;
  // Tarayıcı ses kaydı webm üretir; yalnızca gönderimde kabul edilir, WAHA dönüştürür.
  const kind = mimetype === "audio/webm" ? "audio" : mediaKind(mimetype);
  if (!kind || !matchesContent(mimetype, data)) return null;
  if (kind === "audio") return { kind: "voice", mimetype, filename: "ses", data };
  // WAHA belgesi: fotoğraf JPEG, video MP4 olmalı. Diğerleri belge olarak gider.
  if (mimetype === "image/jpeg") return { kind: "image", mimetype, filename: "foto.jpg", data };
  if (mimetype === "video/mp4") return { kind: "video", mimetype, filename: "video.mp4", data };
  const filename =
    kind === "file" ? downloadName(name, mimetype) : `dosya.${mimetype.split("/")[1]}`;
  return { kind: "file", mimetype, filename, data };
}
