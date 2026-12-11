/*
 * K31: yalnız deneme Zoho hesabı. Normal hesap adresi (www) canlı hesapla aynıdır; bu yüzden
 * Zoho'ya yazmadan önce deneme hesabındaki belirli Lead okunur. Kayıt kimliği hesaba özgüdür.
 *
 * Kapı yalnız API adresi `www.` ile başlıyorsa devrededir (sandbox/developer adresleri canlı
 * değildir). Doğrulama sunucu açılışında değil, Zoho'ya İLK yazma denemesinde çalışır; başarısızsa
 * TRIAL_RETRY_MS'de bir yeniden dener; bağlantı değişince (reset) baştan başlar.
 *
 * Kapı için yalnız "Lead gerçekten okundu" (200 ve data[0].id eşleşir) yeterlidir; Owner alanı
 * koşul değildir (eksikse yalnız bilgi olarak `owner_incomplete` kalır). Hata nedeni güvenli bir
 * koda indirgenir (TrialReason); notlar sabit metindir: kimlik değeri, belirteç, Zoho yanıt
 * gövdesi veya telefon nota/günlüğe girmez (K45).
 */
import { TRIAL_NOTES, type TrialNoteKey } from "./trial-notes.js";
import { ZohoError, type ZohoLeadProbe } from "./zoho.js";

export const TRIAL_RETRY_MS = 300_000;

/** ok: doğrulandı ya da kapı devrede değil; diğerleri kapalı nedenleri. */
export type TrialState = "ok" | "untried" | "missing_id" | "unreadable";

/** "unreadable" nedeni (ve kapı açıkken bilgi olarak owner_incomplete). */
export type TrialReason =
  "not_connected" | "token" | "scope" | "not_found" | "network" | "other" | "owner_incomplete";

export { TRIAL_NOTES, type TrialNoteKey } from "./trial-notes.js";

/** Okuma hatasını güvenli nedene indirger (ZohoError.code zaten güvenli koddur). */
export function trialReason(error: unknown): Exclude<TrialReason, "owner_incomplete"> {
  if (!(error instanceof ZohoError)) return "network";
  const { code, status } = error;
  if (code === "not_connected") return "not_connected";
  // Kapsam kodu durumdan önce: Zoho kapsam eksikliğini 401 ile de bildirebilir.
  if (/OAUTH_SCOPE_MISMATCH|NO_PERMISSION/.test(code)) return "scope";
  if (status === 401 || code.startsWith("oauth_") || /INVALID_TOKEN|AUTHENTICATION/.test(code)) {
    return "token";
  }
  if (status === 403) return "scope";
  if (status === 404 || code === "INVALID_DATA" || code === "INVALID_URL_PATTERN") {
    return "not_found";
  }
  if (status === 0 || status === 429 || status >= 500) return "network";
  return "other";
}

export function createTrialGuard(deps: {
  apiBase: string;
  leadId: string;
  zoho: Pick<ZohoLeadProbe, "leadProbe">;
  now?: () => number;
  /** Yalnız güvenli neden kodu; kimlik/yanıt verilmez. */
  logError?: (context: string, code: string) => void;
}) {
  const now = deps.now ?? Date.now;
  // Sandbox ve Developer ortamları canlı hesap değildir.
  const nonLive = !new URL(deps.apiBase).hostname.startsWith("www.");
  const initial = (): TrialState => (nonLive ? "ok" : "untried");
  let state: TrialState = initial();
  let reason: TrialReason | null = null;
  let retryAt = 0;
  // D3: reset sırasında süren doğrulama eski hesabın sonucunu yeni duruma yazmasın.
  let generation = 0;

  const check = async (): Promise<boolean> => {
    retryAt = now() + TRIAL_RETRY_MS;
    if (!/^[0-9]+$/.test(deps.leadId)) {
      state = "missing_id";
      reason = null;
      return false;
    }
    const started = generation;
    let next: TrialReason | null;
    try {
      const probe = await deps.zoho.leadProbe(deps.leadId);
      next = !probe.found ? "not_found" : probe.ownerComplete ? null : "owner_incomplete";
    } catch (error) {
      next = trialReason(error);
    }
    // Okuma sürerken bağlantı değiştiyse sonuç eski hesaba aittir: yazılmaz, izin verilmez.
    if (started !== generation) return false;
    const ok = next === null || next === "owner_incomplete";
    state = ok ? "ok" : "unreadable";
    reason = next;
    if (!ok && next) deps.logError?.("deneme_hesabi", next);
    return ok;
  };

  const noteKey = (): TrialNoteKey | null => {
    if (state === "ok") return null;
    if (state === "unreadable")
      return (reason as Exclude<TrialReason, "owner_incomplete">) ?? "other";
    return state;
  };

  return {
    /**
     * Bağlantı değişti (ADR-014): önceki hesabın doğrulaması geçersizdir; deneme Lead'i yeni
     * belirteçle yeniden okunur.
     */
    reset(): void {
      generation += 1;
      state = initial();
      reason = null;
      retryAt = 0;
    },
    state: (): TrialState => state,
    /** Son okumanın güvenli nedeni (kapı açıkken yalnız owner_incomplete olabilir). */
    reason: (): TrialReason | null => reason,
    /** Panelde gösterilecek kapalı olma nedeni; açıksa null. */
    note: (): string | null => {
      const key = noteKey();
      return key ? TRIAL_NOTES[key] : null;
    },
    async allowed(): Promise<boolean> {
      if (state === "ok") return true;
      if (now() < retryAt) return false;
      return check();
    },
    /**
     * Yönetici "Şimdi yeniden dene" (K45): bekleme süresini atlayıp hemen yeniden okur ve nedeni
     * yeniden değerlendirir. Sıklık sınırı çağıran uçtadır. Kapı devrede değilse istek atmaz.
     */
    async retryNow(): Promise<{ state: TrialState; reason: TrialReason | null }> {
      if (!nonLive) await check();
      return { state, reason };
    },
  };
}
