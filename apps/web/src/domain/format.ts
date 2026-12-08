import type { Message } from "./types";

/** 12 -> "0:12" */
export function formatSeconds(total: number): string {
  const safe = Math.max(0, Math.floor(total));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** 102 -> "1:42" */
export function formatCountdown(total: number): string {
  return formatSeconds(total);
}

/** "Prof. Dr. Selim Karaaslan" -> "SK" */
export function initials(name: string): string {
  const words = name.split(/\s+/).filter((word) => word.length > 0);
  const meaningful = words.filter((word) => !/^(dr|prof|op|uz|doç)\.?$/i.test(word));
  const source = meaningful.length > 0 ? meaningful : words;
  return source
    .slice(0, 2)
    .map((word) => word[0] ?? "")
    .join("")
    .toLocaleUpperCase("tr-TR");
}

/** Liste satırındaki tek satırlık önizleme. */
export function previewOf(message: Message | undefined): string {
  if (!message) return "Henüz mesaj yok";
  const { body } = message;
  switch (body.type) {
    case "text":
      return body.text;
    case "image":
      return "Fotoğraf";
    case "audio":
      return `Ses kaydı ${formatSeconds(body.seconds)}`;
    case "file":
      return body.name;
    case "unavailable":
      return "Medya indirilemedi";
  }
}
