/*
 * K31: yalnız deneme Zoho hesabı. Normal hesap adresi (www) canlı hesapla aynıdır; bu yüzden
 * Zoho'ya yazmadan önce deneme hesabındaki belirli Lead okunur. Kayıt kimliği hesaba özgüdür.
 */
import type { ZohoLeads } from "./zoho.js";

const RETRY_MS = 300_000;

export function createTrialGuard(deps: {
  apiBase: string;
  leadId: string;
  zoho: Pick<ZohoLeads, "leadOwner">;
  now?: () => number;
}) {
  const now = deps.now ?? Date.now;
  // Sandbox ve Developer ortamları canlı hesap değildir.
  let verified = !new URL(deps.apiBase).hostname.startsWith("www.");
  let retryAt = 0;
  let note: string | null = verified ? null : "Zoho deneme hesabı henüz doğrulanmadı.";

  return {
    /** Panelde gösterilecek kapalı olma nedeni; açıksa null. */
    note: () => note,
    async allowed(): Promise<boolean> {
      if (verified || now() < retryAt) return verified;
      retryAt = now() + RETRY_MS;
      if (!/^[0-9]+$/.test(deps.leadId)) {
        note = "Zoho kapalı: ZOHO_TRIAL_LEAD_ID (deneme hesabındaki bir Lead) tanımlı değil.";
        return false;
      }
      try {
        verified = (await deps.zoho.leadOwner(deps.leadId)) !== null;
      } catch {
        verified = false;
      }
      note = verified
        ? null
        : "Zoho kapalı: deneme hesabı doğrulanamadı (deneme Lead'i okunamadı).";
      return verified;
    },
  };
}
