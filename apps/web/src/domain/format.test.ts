import { describe, expect, it } from "vitest";

import { formatCountdown, formatSeconds, initials, previewOf } from "./format";
import type { Message } from "./types";

describe("formatSeconds", () => {
  it("dakika:saniye biçimler", () => {
    expect(formatSeconds(0)).toBe("0:00");
    expect(formatSeconds(9)).toBe("0:09");
    expect(formatSeconds(72)).toBe("1:12");
    expect(formatSeconds(600)).toBe("10:00");
  });

  it("ondalık ve negatif değerleri güvenli biçimler", () => {
    expect(formatSeconds(11.6)).toBe("0:11");
    expect(formatSeconds(-4)).toBe("0:00");
  });

  it("geri sayımda aynı biçimi kullanır", () => {
    expect(formatCountdown(102)).toBe("1:42");
  });
});

describe("initials", () => {
  it("iki kelimeden baş harf üretir", () => {
    expect(initials("Ayşe Yıldız")).toBe("AY");
    expect(initials("Diş Ekibi")).toBe("DE");
  });

  it("unvanları atlar", () => {
    expect(initials("Prof. Dr. Selim Karaaslan")).toBe("SK");
    expect(initials("Dr. Elif")).toBe("E");
  });

  it("tek kelime ve boşluklu girişte çökmez", () => {
    expect(initials("Zeynep")).toBe("Z");
    expect(initials("  ")).toBe("");
  });
});

describe("previewOf", () => {
  const base = { id: "m1", direction: "in", at: "10:00", day: "today" } as const;

  it("metni olduğu gibi döner", () => {
    const message: Message = { ...base, body: { type: "text", text: "Randevu alabilir miyim?" } };
    expect(previewOf(message)).toBe("Randevu alabilir miyim?");
  });

  it("medya türlerini okunur etikete çevirir", () => {
    expect(previewOf({ ...base, body: { type: "image", alt: "röntgen" } })).toBe("Fotoğraf");
    expect(previewOf({ ...base, body: { type: "audio", seconds: 12 } })).toBe("Ses kaydı 0:12");
    expect(previewOf({ ...base, body: { type: "file", name: "form.pdf", size: "84 KB" } })).toBe(
      "form.pdf",
    );
    expect(previewOf({ ...base, body: { type: "unavailable", reason: "indirilemedi" } })).toBe(
      "Medya indirilemedi",
    );
  });

  it("mesaj yokken nötr metin döner", () => {
    expect(previewOf(undefined)).toBe("Henüz mesaj yok");
  });
});
