import { describe, expect, it } from "vitest";

import {
  GUIDE_HASH,
  NEW_LINE_HASH,
  inboxHash,
  linesSection,
  parseHash,
  settingsHash,
  settingsSection,
  viewHash,
} from "./route";

describe("yönlendirme", () => {
  it("görünümü ve sohbet kimliğini okur", () => {
    expect(parseHash("")).toEqual({ view: "inbox", chatId: null });
    expect(parseHash("#/inbox/abc/")).toEqual({ view: "inbox", chatId: "abc" });
    for (const view of ["follow", "lines", "users", "reports", "settings", "myline"] as const) {
      expect(parseHash(viewHash(view))).toEqual({ view, chatId: null });
    }
    expect(parseHash("#/bilinmeyen")).toEqual({ view: "inbox", chatId: null });
  });

  it("ayarlar bölümünü okur; ayarlar görünümü sohbet taşımaz", () => {
    expect(parseHash("#/settings/ops")).toEqual({ view: "settings", chatId: null });
    expect(settingsSection("#/settings/ops")).toBe("ops");
    expect(settingsSection("#/settings")).toBeNull();
    expect(settingsSection("#/inbox/ops")).toBeNull();
    expect(settingsHash("ops")).toBe("#/settings/ops");
    expect(settingsHash()).toBe("#/settings");
  });

  it("kullanım kılavuzu Ayarlar altındadır ama ayrı görünümdür", () => {
    expect(GUIDE_HASH).toBe("#/settings/kilavuz");
    expect(parseHash("#/settings/kilavuz")).toEqual({ view: "guide", chatId: null });
    expect(parseHash("#/settings/kilavuz/")).toEqual({ view: "guide", chatId: null });
    expect(viewHash("guide")).toBe(GUIDE_HASH);
    expect(parseHash(viewHash("guide"))).toEqual({ view: "guide", chatId: null });
    // Diğer Ayarlar bölümleri Ayarlar görünümünde kalır.
    expect(parseHash("#/settings/zoho")).toEqual({ view: "settings", chatId: null });
  });

  it("yeni hat alt yolu Hatlar görünümündedir; bölüm okunur", () => {
    expect(NEW_LINE_HASH).toBe("#/lines/yeni");
    expect(parseHash("#/lines/yeni")).toEqual({ view: "lines", chatId: null });
    expect(parseHash("#/lines/yeni/")).toEqual({ view: "lines", chatId: null });
    expect(linesSection(NEW_LINE_HASH)).toBe("yeni");
    expect(linesSection("#/lines/yeni/")).toBe("yeni");
    expect(linesSection("#/lines")).toBeNull();
    expect(linesSection("#/lines/")).toBeNull();
    expect(linesSection("#/settings/yeni")).toBeNull();
    expect(linesSection("#/inbox/yeni")).toBeNull();
    expect(linesSection("")).toBeNull();
  });

  it("sohbet seçimini kodlar", () => {
    expect(inboxHash("a b")).toBe("#/inbox/a%20b");
    expect(inboxHash(null)).toBe("#/inbox");
  });
});
