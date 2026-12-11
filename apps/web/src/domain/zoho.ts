import { TRIAL_NOTES, type TrialNoteKey } from "../../../sandbox/src/trial-notes.js";

/** Zoho bağlantısı (ADR-014): geri dönüş sorgusu ve hata açıklamaları. */

const REASONS: Record<string, string> = {
  gecersiz_istek: "Bağlantı isteği geçersizdi. Yeniden deneyin.",
  state_gecersiz:
    "Bağlantı oturumu geçersiz veya süresi doldu (10 dakika). Aynı tarayıcıdan yeniden deneyin.",
  yetki_yok: "Bu işlem için yönetici yetkisi gerekir.",
  reddedildi: "Zoho'da izin verilmedi. Bağlanmak için izni onaylayın.",
  kod_yok: "Zoho yetkilendirme kodu göndermedi. Yeniden deneyin.",
  degisim_basarisiz:
    "Zoho yetkilendirme kodunu kabul etmedi. İstemci kimliği, veri merkezi ve yönlendirme adresini kontrol edin.",
  refresh_yok: "Zoho kalıcı izin vermedi. Yeniden bağlanırken izni onaylayın.",
};

const GENERIC = "Zoho bağlantısı kurulamadı.";

export type ZohoReturn = { kind: "ok" } | { kind: "error"; message: string } | null;

/** `/?zoho=ok` veya `/?zoho=hata&neden=<kod>`; bilinmeyen kod genel mesaja düşer (yansıtılmaz). */
export function parseZohoReturn(search: string): ZohoReturn {
  const params = new URLSearchParams(search);
  const result = params.get("zoho");
  if (result === "ok") return { kind: "ok" };
  if (result !== "hata") return null;
  const reason = params.get("neden") ?? "";
  return { kind: "error", message: Object.hasOwn(REASONS, reason) ? REASONS[reason]! : GENERIC };
}

/** Sunucunun sakladığı son hata kodunun Türkçe açıklaması. */
export function lastErrorLabel(code: string | null): string | null {
  if (!code) return null;
  if (code.startsWith("oauth_")) {
    return "Zoho erişimi reddetti (izin geçersiz olabilir). Yeniden bağlanın.";
  }
  return "Son bağlantı denemesi başarısız oldu.";
}

/** K40 ilk aktarım: yalnız iş veya atlanan alan varsa kısa durum satırı (yönetici bandı). */
export function firstTransferNote(
  status: { pending: number; failed: number; skippedFields: string[] } | null | undefined,
): string | null {
  if (!status) return null;
  const parts = [
    status.pending + status.failed > 0 &&
      `İlk aktarım: ${status.pending} bekliyor, ${status.failed} hatalı`,
    status.skippedFields.length > 0 && `Zoho alanı atlandı: ${status.skippedFields.join(", ")}`,
  ].filter((p): p is string => !!p);
  return parts.join(" · ") || null;
}

/**
 * Sunucunun genel Zoho notu (`state.zohoNote`) için bant sınıflandırması (dilim 9, yalnız
 * görünüm). Sunucu metni değişmez; arayüz yalnız başlık verir. Ayrım: OAuth bağlantısı (kart
 * rozeti) ile deneme hesabı doğrulaması (Zoho'ya yazma kapısı) farklı durumlardır.
 */
export type ZohoNotice = {
  kind: "gate" | "oauth" | "config" | "other";
  title: string;
  detail: string;
  /** Deneme hesabı kapısının tanınan durumu (K45); eski/bilinmeyen kapı metninde yok. */
  trial?: TrialNoteKey;
  /** "Şimdi yeniden dene" anlamlı mı (kimlik eksikse yeniden başlatma gerekir, anlamsız). */
  retry?: boolean;
  /** Neden OAuth bağlantısının kendisi mi (bant "OAuth bundan ayrıdır" demez). */
  oauthRelated?: boolean;
};

/**
 * Deneme hesabı kapısı durumları (sunucu trial-guard.ts TRIAL_NOTES, eşitlikle tanınır) ve
 * kullanıcıdan beklenen eylem. Değer veya sır yazılmaz; yalnız değişken adı.
 */
export const TRIAL_ACTIONS: Record<
  TrialNoteKey,
  { action: string; retry: boolean; oauthRelated: boolean }
> = {
  untried: {
    action: "Hemen denemek için Şimdi yeniden dene.",
    retry: true,
    oauthRelated: false,
  },
  missing_id: {
    action:
      ".env içinde ZOHO_TRIAL_LEAD_ID'yi deneme hesabındaki bir Lead'in sayısal kimliğine ayarlayıp sunucuyu yeniden başlatın.",
    retry: false,
    oauthRelated: false,
  },
  not_connected: {
    action: "Ayarlar › Zoho bağlantısı'ndan Zoho'ya bağlanın.",
    retry: false,
    oauthRelated: true,
  },
  token: {
    action: "Zoho bağlantısını yenileyin: Ayarlar › Zoho bağlantısı › Yeniden bağlan.",
    retry: true,
    oauthRelated: true,
  },
  scope: {
    action:
      "Bağlantıyı Lead okuma izniyle (ZohoCRM.modules.leads.READ) yeniden kurun: Ayarlar › Zoho bağlantısı › Yeniden bağlan.",
    retry: true,
    oauthRelated: true,
  },
  not_found: {
    action:
      "ZOHO_TRIAL_LEAD_ID bu hesaba ait değil: .env'deki değeri bağlı Zoho hesabındaki bir Lead'in sayısal kimliğiyle değiştirip sunucuyu yeniden başlatın.",
    retry: true,
    oauthRelated: false,
  },
  network: {
    action: "Ağ bağlantısını denetleyin; kendiliğinden yeniden denenir.",
    retry: true,
    oauthRelated: false,
  },
  other: {
    action: "Sürerse Zoho bağlantısını yenileyin (Ayarlar › Zoho bağlantısı).",
    retry: true,
    oauthRelated: false,
  },
};

const trialKeyOf = (text: string): TrialNoteKey | null =>
  (Object.keys(TRIAL_NOTES) as TrialNoteKey[]).find((k) => TRIAL_NOTES[k] === text) ?? null;

const capitalize = (s: string) => s.charAt(0).toLocaleUpperCase("tr-TR") + s.slice(1);

export function zohoNotice(note: string | null | undefined): ZohoNotice | null {
  const text = note?.trim();
  if (!text) return null;
  const trial = trialKeyOf(text);
  if (trial) {
    const { action, retry, oauthRelated } = TRIAL_ACTIONS[trial];
    return {
      kind: "gate",
      title: "Zoho'ya yazma kapalı",
      detail: `${capitalize(text.replace(/^Zoho kapalı:\s*/i, ""))} ${action}`,
      trial,
      retry,
      oauthRelated,
    };
  }
  if (/deneme hesab|ZOHO_TRIAL_LEAD_ID/i.test(text)) {
    return {
      kind: "gate",
      title: "Zoho'ya yazma kapalı",
      detail: capitalize(text.replace(/^Zoho kapalı:\s*/i, "")),
    };
  }
  if (/^Zoho bağlı değil/i.test(text)) {
    return {
      kind: "oauth",
      title: "Zoho bağlı değil",
      detail: "Ayarlar › Zoho bağlantısı bölümünden bağlanın.",
    };
  }
  if (/^Zoho kapalı/i.test(text)) {
    return {
      kind: "config",
      title: "Zoho kapalı",
      detail: "Sunucuda Zoho anahtarı tanımlı değil.",
    };
  }
  return { kind: "other", title: "Zoho", detail: text };
}

export type ZohoWriteGate = {
  tone: "ok" | "warn" | "danger" | "neutral";
  icon: "check" | "alert" | "shield" | "pause";
  label: string;
  detail: string;
  /** "Şimdi yeniden dene" düğmesi gösterilsin mi (K45). */
  retry?: boolean;
};

/** POST /api/zoho/trial-check sonucu → kart durum satırı metni (K45). */
export function trialCheckText(res: {
  ok: boolean;
  status?: number;
  code?: string;
  state?: string;
  reason?: string | null;
}): { note: string | null; error: string | null } {
  if (!res.ok) {
    if (res.code === "too_soon")
      return { note: null, error: "Az önce denendi; 30 saniye sonra yeniden deneyin." };
    if (res.code === "killed")
      return { note: null, error: "Kapatma anahtarı açık; Zoho okunmadı." };
    if (res.code === "not_connected")
      return { note: null, error: "Zoho bağlı değil; önce bağlanın." };
    return { note: null, error: "Deneme yapılamadı." };
  }
  if (res.state === "ok") {
    return {
      note:
        res.reason === "owner_incomplete"
          ? "Deneme hesabı doğrulandı; Zoho'ya yazma açık. Not: deneme Lead'inin sahip (Owner) bilgisi eksik."
          : "Deneme hesabı doğrulandı; Zoho'ya yazma açık.",
      error: null,
    };
  }
  return { note: null, error: "Hâlâ doğrulanamadı; nedeni yukarıda yazıyor." };
}

/**
 * Zoho kartındaki "Zoho'ya yazma" satırı. Not yoksa kapının açık olduğu iddia edilmez: sunucu
 * engel bildirmiyor demektir ("Engel bildirilmedi").
 */
export function zohoWriteGate(note: string | null | undefined, killed: boolean): ZohoWriteGate {
  if (killed) {
    return {
      tone: "danger",
      icon: "shield",
      label: "Durduruldu",
      detail: "Kapatma anahtarı açık; İşletme bölümünden kaldırılır.",
    };
  }
  const notice = zohoNotice(note);
  if (notice?.kind === "gate") {
    return {
      tone: "warn",
      icon: "alert",
      label: notice.trial === "untried" ? "Henüz denenmedi" : "Kapalı",
      detail: notice.detail,
      retry: notice.retry === true,
    };
  }
  if (notice) {
    return {
      tone: "neutral",
      icon: "pause",
      label: "Bağlantı bekleniyor",
      detail: "Yazma, bağlantı kurulduktan sonra deneme hesabı doğrulanınca açılır.",
    };
  }
  return {
    tone: "ok",
    icon: "check",
    label: "Engel bildirilmedi",
    detail: "Sunucu deneme hesabı doğrulamasında engel bildirmiyor.",
  };
}
