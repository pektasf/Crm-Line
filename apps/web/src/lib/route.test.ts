import { describe, expect, it } from "vitest";

import { inboxHash, parseHash, settingsHash, settingsSection, viewHash } from "./route";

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

  it("sohbet seçimini kodlar", () => {
    expect(inboxHash("a b")).toBe("#/inbox/a%20b");
    expect(inboxHash(null)).toBe("#/inbox");
  });
});
