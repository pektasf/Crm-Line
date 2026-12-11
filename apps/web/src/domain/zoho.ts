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
};

const capitalize = (s: string) => s.charAt(0).toLocaleUpperCase("tr-TR") + s.slice(1);

export function zohoNotice(note: string | null | undefined): ZohoNotice | null {
  const text = note?.trim();
  if (!text) return null;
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
};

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
    return { tone: "warn", icon: "alert", label: "Kapalı", detail: notice.detail };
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
