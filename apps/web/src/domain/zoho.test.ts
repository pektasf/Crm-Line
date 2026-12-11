import { TRIAL_NOTES, type TrialNoteKey } from "../../../sandbox/src/trial-notes.js";
import { describe, expect, it } from "vitest";

import {
  firstTransferNote,
  lastErrorLabel,
  parseZohoReturn,
  TRIAL_ACTIONS,
  trialCheckText,
  zohoNotice,
  zohoWriteGate,
} from "./zoho";

describe("ilk aktarım durumu (K40)", () => {
  it("yalnız iş veya atlanan alan varsa yazar", () => {
    expect(firstTransferNote(null)).toBeNull();
    expect(firstTransferNote({ pending: 0, failed: 0, skippedFields: [] })).toBeNull();
    expect(firstTransferNote({ pending: 2, failed: 1, skippedFields: ["Languages"] })).toBe(
      "İlk aktarım: 2 bekliyor, 1 hatalı · Zoho alanı atlandı: Languages",
    );
  });
});

describe("Zoho dönüş sorgusu", () => {
  it("başarı ve hata kodlarını çözer", () => {
    expect(parseZohoReturn("?zoho=ok")).toEqual({ kind: "ok" });
    expect(parseZohoReturn("?zoho=hata&neden=reddedildi")).toMatchObject({
      kind: "error",
      message: expect.stringContaining("izin verilmedi"),
    });
  });

  it("zoho parametresi yoksa null", () => {
    expect(parseZohoReturn("")).toBeNull();
    expect(parseZohoReturn("?baska=1")).toBeNull();
  });

  it("bilinmeyen kod genel mesaja düşer ve yansıtılmaz", () => {
    for (const neden of ["<script>alert(1)</script>", "__proto__", "toString"]) {
      expect(parseZohoReturn(`?zoho=hata&neden=${encodeURIComponent(neden)}`)).toEqual({
        kind: "error",
        message: "Zoho bağlantısı kurulamadı.",
      });
    }
  });

  it("son hata etiketi", () => {
    expect(lastErrorLabel(null)).toBeNull();
    expect(lastErrorLabel("oauth_invalid_code")).toContain("Yeniden bağlanın");
    expect(lastErrorLabel("exchange_invalid_code")).toBe("Son bağlantı denemesi başarısız oldu.");
  });
});

describe("Zoho bildirimi sınıflandırma (dilim 9, yalnız görünüm)", () => {
  it("not yoksa bildirim yok", () => {
    expect(zohoNotice(null)).toBeNull();
    expect(zohoNotice("")).toBeNull();
  });

  it("deneme hesabı notu yazma kapısıdır; OAuth bağlantısıyla karışmaz", () => {
    expect(
      zohoNotice("Zoho kapalı: deneme hesabı doğrulanamadı (deneme Lead'i okunamadı)."),
    ).toEqual({
      kind: "gate",
      title: "Zoho'ya yazma kapalı",
      detail: "Deneme hesabı doğrulanamadı (deneme Lead'i okunamadı).",
    });
    expect(zohoNotice("Zoho deneme hesabı henüz doğrulanmadı.")?.kind).toBe("gate");
    expect(
      zohoNotice("Zoho kapalı: ZOHO_TRIAL_LEAD_ID (deneme hesabındaki bir Lead) tanımlı değil."),
    ).toMatchObject({ kind: "gate", detail: expect.stringMatching(/^ZOHO_TRIAL_LEAD_ID/) });
  });

  it("bağlantı yok ve anahtar yok ayrı başlık alır; eski 'Hatlar' yönlendirmesi Ayarlar'a döner", () => {
    expect(zohoNotice("Zoho bağlı değil: Hatlar sayfasından bağlanın.")).toEqual({
      kind: "oauth",
      title: "Zoho bağlı değil",
      detail: "Ayarlar › Zoho bağlantısı bölümünden bağlanın.",
    });
    expect(zohoNotice("Zoho kapalı (anahtar yok).")).toEqual({
      kind: "config",
      title: "Zoho kapalı",
      detail: "Sunucuda Zoho anahtarı tanımlı değil.",
    });
  });

  it("bilinmeyen not olduğu gibi gösterilir", () => {
    expect(zohoNotice("Başka bir durum")).toEqual({
      kind: "other",
      title: "Zoho",
      detail: "Başka bir durum",
    });
  });
});

describe("Zoho'ya yazma satırı (kart)", () => {
  it("kapatma anahtarı her şeyden önce gelir", () => {
    expect(zohoWriteGate("Zoho deneme hesabı henüz doğrulanmadı.", true)).toMatchObject({
      tone: "danger",
      label: "Durduruldu",
    });
  });

  it("kapı notu varsa kapalı ve nedeni", () => {
    expect(
      zohoWriteGate("Zoho kapalı: deneme hesabı doğrulanamadı (deneme Lead'i okunamadı).", false),
    ).toEqual({
      tone: "warn",
      icon: "alert",
      label: "Kapalı",
      detail: "Deneme hesabı doğrulanamadı (deneme Lead'i okunamadı).",
      retry: false,
    });
  });

  it("bağlantı notu kapı durumu değildir: önce bağlantı", () => {
    expect(zohoWriteGate("Zoho bağlı değil: Hatlar sayfasından bağlanın.", false)).toMatchObject({
      tone: "neutral",
      label: "Bağlantı bekleniyor",
    });
  });

  it("not yoksa engel bildirilmedi (açık olduğu iddia edilmez)", () => {
    expect(zohoWriteGate(null, false)).toMatchObject({ tone: "ok", label: "Engel bildirilmedi" });
  });
});

describe("deneme hesabı kapısı durumları (K45)", () => {
  const keys = Object.keys(TRIAL_NOTES) as TrialNoteKey[];

  it("her sunucu notu tanınır, eyleme dönük açıklama alır; sır/değer yok", () => {
    for (const key of keys) {
      const n = zohoNotice(TRIAL_NOTES[key])!;
      expect(n).toMatchObject({ kind: "gate", trial: key, retry: TRIAL_ACTIONS[key].retry });
      expect(n.detail).toContain(TRIAL_ACTIONS[key].action);
      expect(n.detail).not.toMatch(/^Zoho kapalı/);
    }
    expect(Object.keys(TRIAL_ACTIONS).sort()).toEqual([...keys].sort());
  });

  it("üç ana durum ayrı: henüz denenmedi, kimlik yok, okunamadı", () => {
    expect(zohoNotice(TRIAL_NOTES.untried)!.detail).toMatch(/ilk Zoho yazmasında/);
    expect(zohoNotice(TRIAL_NOTES.missing_id)!.detail).toMatch(/yeniden başlatın/);
    expect(zohoNotice(TRIAL_NOTES.missing_id)!.retry).toBe(false);
    expect(zohoNotice(TRIAL_NOTES.not_found)!.detail).toMatch(/bu hesaba ait değil/);
    expect(zohoNotice(TRIAL_NOTES.token)!.detail).toMatch(/Yeniden bağlan/);
    expect(zohoNotice(TRIAL_NOTES.scope)!.detail).toMatch(/ZohoCRM\.modules\.leads\.READ/);
    expect(zohoNotice(TRIAL_NOTES.token)!.oauthRelated).toBe(true);
    expect(zohoNotice(TRIAL_NOTES.not_found)!.oauthRelated).toBe(false);
  });

  it("kart satırı: henüz denenmedi ayrı etiket, yeniden dene düğmesi", () => {
    expect(zohoWriteGate(TRIAL_NOTES.untried, false)).toMatchObject({
      label: "Henüz denenmedi",
      retry: true,
    });
    expect(zohoWriteGate(TRIAL_NOTES.missing_id, false)).toMatchObject({
      label: "Kapalı",
      retry: false,
    });
  });

  it("yeniden dene sonucu metne döner", () => {
    expect(trialCheckText({ ok: true, state: "ok", reason: null }).note).toMatch(/doğrulandı/);
    expect(trialCheckText({ ok: true, state: "ok", reason: "owner_incomplete" }).note).toMatch(
      /Owner/,
    );
    expect(trialCheckText({ ok: true, state: "unreadable", reason: "scope" }).error).toMatch(
      /Hâlâ/,
    );
    expect(trialCheckText({ ok: false, code: "too_soon" }).error).toMatch(/30 saniye/);
    expect(trialCheckText({ ok: false, code: "killed" }).error).toMatch(/Kapatma/);
    expect(trialCheckText({ ok: false }).error).toBeTruthy();
  });
});
