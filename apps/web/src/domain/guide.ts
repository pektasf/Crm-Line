/**
 * Kullanım kılavuzu (K45): bölüm listesi ve koddan alınan sayılar. Kılavuz metni statiktir;
 * sayılar kuralın kendi sabitinden okunur ya da testle sabitlenir (uydurma yok).
 */
import { SEND_RESULTS, type SendResult } from "../../../sandbox/src/sender.js";

export const GUIDE_SECTIONS = [
  { id: "baslangic", title: "Başlangıç: giriş ve roller" },
  { id: "hatlar", title: "Hatlar" },
  { id: "gelen", title: "Gelen kutusu" },
  { id: "not", title: "İç not" },
  { id: "etiket", title: "Etiketler ve hazır yanıtlar" },
  { id: "zoho", title: "Zoho bağlantısı ve Lead eşleşmesi" },
  { id: "takip", title: "Takip" },
  { id: "raporlar", title: "Raporlar" },
  { id: "kullanicilar", title: "Kullanıcılar" },
  { id: "kapatma", title: "Kapatma anahtarı" },
  { id: "kisayollar", title: "Klavye kısayolları" },
  { id: "sss", title: "Sık sorulanlar ve sorun giderme" },
] as const;

export type GuideSectionId = (typeof GUIDE_SECTIONS)[number]["id"];

export const guideAnchor = (id: GuideSectionId) => `kilavuz-${id}`;

/** Giriş kilidi (sandbox auth.ts MAX_FAILURES, LOCK_MS; eşitlik testte). */
export const LOGIN_LOCK = { failures: 5, minutes: 15 } as const;

/** Lead açma saatlik sınırı (lead-sync.ts HOURLY_CREATE_LIMIT; dışa açık değil, testte metinle). */
export const LEAD_CREATE_PER_HOUR = 8;

/** "Mesaj gitmiyor" yanıtları: gönderim kapısının kendi sonuç metinleri (sender.ts). */
export const SEND_PROBLEMS: readonly { code: SendResult; text: string }[] = (
  Object.keys(SEND_RESULTS) as SendResult[]
)
  .filter((code) => code !== "sent")
  .map((code) => ({ code, text: SEND_RESULTS[code] }));
