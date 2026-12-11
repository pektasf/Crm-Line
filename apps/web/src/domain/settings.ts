/** Ayarlar sayfası görünüm hesapları (yalnız gösterim; iş kuralı değil). */
import { CRITICAL_MINUTES, WARN_MINUTES } from "../../../sandbox/src/wait-levels.js";

export const SETTINGS_SECTIONS = [
  { id: "account", label: "Hesap" },
  { id: "zoho", label: "Zoho bağlantısı" },
  { id: "canned", label: "Hazır yanıtlar" },
  { id: "tags", label: "Etiketler" },
  { id: "ops", label: "İşletme" },
  { id: "shortcuts", label: "Kısayollar" },
  { id: "info", label: "Bilgi" },
] as const;

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]["id"];

export const isSettingsSection = (id: string | null | undefined): id is SettingsSectionId =>
  SETTINGS_SECTIONS.some((s) => s.id === id);

/** Metnin ilk boş olmayan satırı (liste önizlemesi). */
export const firstLine = (body: string): string =>
  body
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l !== "") ?? "";

export const cannedScopeLabel = (shared: boolean) => (shared ? "Ortak" : "Kişisel");

export const waitThresholdText = () => `${WARN_MINUTES} dk dikkat, ${CRITICAL_MINUTES} dk kritik`;

export const ownerSyncText = (sync: { intervalSec: number } | null | undefined) =>
  sync ? `${sync.intervalSec} sn` : "—";
