/*
 * Deneme hesabı kapısının panel notları (K31, K45). Bağımlılıksız ayrı dosya: arayüz
 * (apps/web domain/zoho.ts) içe alır ve eşitlikle ayırt eder. Not kimlik değeri, belirteç veya
 * Zoho yanıtı taşımaz.
 */
const UNREADABLE = "Zoho kapalı: deneme hesabı doğrulanamadı";
const RETRY = "5 dakikada bir yeniden denenir.";

/**
 * Panel notları (state.zohoNote). Arayüz (domain/zoho.ts) bu sabitleri içe alıp eşitlikle
 * ayırt eder; metin değişirse iki taraf birlikte değişir (test).
 */
export const TRIAL_NOTES = {
  untried: "Zoho deneme hesabı henüz denenmedi: ilk Zoho yazmasında kontrol edilir.",
  missing_id: "Zoho kapalı: deneme Lead kimliği (ZOHO_TRIAL_LEAD_ID) tanımlı değil.",
  not_connected: `${UNREADABLE}: Zoho bağlantısı (belirteç) yok. ${RETRY}`,
  token: `${UNREADABLE}: Zoho belirteci geçersiz ya da süresi dolmuş (401). ${RETRY}`,
  scope: `${UNREADABLE}: Lead okuma izni yok (kapsam eksik, 403). ${RETRY}`,
  not_found: `${UNREADABLE}: deneme Lead'i bu Zoho hesabında bulunamadı (404). ${RETRY}`,
  network: `${UNREADABLE}: Zoho'ya ulaşılamadı (ağ, zaman aşımı ya da Zoho hatası). ${RETRY}`,
  other: `${UNREADABLE}: Zoho beklenmeyen bir yanıt verdi. ${RETRY}`,
} as const;

export type TrialNoteKey = keyof typeof TRIAL_NOTES;
