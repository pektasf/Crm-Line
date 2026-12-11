import { describe, expect, it } from "vitest";

import { firstTransferNote, lastErrorLabel, parseZohoReturn } from "./zoho";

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
