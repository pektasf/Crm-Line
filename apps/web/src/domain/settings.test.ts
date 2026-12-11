import { describe, expect, it } from "vitest";

import {
  cannedScopeLabel,
  firstLine,
  isSettingsSection,
  ownerSyncText,
  SETTINGS_SECTIONS,
  waitThresholdText,
} from "./settings";

describe("ayarlar görünüm hesapları", () => {
  it("bölüm kimlikleri benzersiz ve tanınır", () => {
    const ids = SETTINGS_SECTIONS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(["account", "zoho", "canned", "tags", "ops", "shortcuts", "info"]);
    expect(isSettingsSection("ops")).toBe(true);
    expect(isSettingsSection("yok")).toBe(false);
    expect(isSettingsSection(null)).toBe(false);
  });

  it("gövdenin ilk boş olmayan satırını verir", () => {
    expect(firstLine("Merhaba\nİkinci satır")).toBe("Merhaba");
    expect(firstLine("\n  \n  Selam  \nx")).toBe("Selam");
    expect(firstLine("")).toBe("");
  });

  it("hazır yanıt kapsamını adlandırır", () => {
    expect(cannedScopeLabel(true)).toBe("Ortak");
    expect(cannedScopeLabel(false)).toBe("Kişisel");
  });

  it("bekleme eşiklerini wait-levels ile aynı yazar", () => {
    expect(waitThresholdText()).toBe("15 dk dikkat, 60 dk kritik");
  });

  it("sahip eşitleme aralığı yoksa tire yazar", () => {
    expect(ownerSyncText(null)).toBe("—");
    expect(ownerSyncText({ intervalSec: 90 })).toBe("90 sn");
  });
});
