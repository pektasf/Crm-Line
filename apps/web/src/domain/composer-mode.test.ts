import { describe, expect, it } from "vitest";

import {
  canSubmit,
  createDraftStore,
  DEFAULT_MODE,
  isComposerRequest,
  isSubmitKey,
  modeAnnouncement,
  modeCopy,
  NOTE_MAX,
  replyGate,
  replyToolsShown,
  type SubmitInput,
} from "./composer-mode";

describe("modeCopy", () => {
  it("varsayılan mod iç nottur", () => {
    expect(DEFAULT_MODE).toBe("note");
  });

  it("not: kilit, amber, 'Yalnız ekip görür', 'Not bırak'; rol verilmezse 'İç not'", () => {
    const c = modeCopy("note");
    expect(c).toMatchObject({
      label: "İç not",
      audience: "Yalnız ekip görür",
      action: "Not bırak",
      tone: "caution",
      icon: "lock",
    });
  });

  it("yönetici görünürlüğünde 'Yalnız yönetici görür'", () => {
    expect(modeCopy("note", "admin").audience).toBe("Yalnız yönetici görür");
  });

  it("yanıt: 'Müşteriye yaz', 'Müşteriye gider', 'WhatsApp'ta gönder'; görünürlük etkilemez", () => {
    expect(modeCopy("reply", "admin")).toMatchObject({
      label: "Müşteriye yaz",
      audience: "Müşteriye gider",
      action: "WhatsApp'ta gönder",
      tone: "accent",
      icon: "whatsapp",
    });
  });
});

describe("modeCopy rol bazlı etiket (S4)", () => {
  it("not sekmesi: yöneticide 'Temsilciye fısıltı (iç not)', danışmanda 'İç not'", () => {
    expect(modeCopy("note", "team", "admin").label).toBe("Temsilciye fısıltı (iç not)");
    expect(modeCopy("note", "team", "agent").label).toBe("İç not");
  });

  it("rol yalnız not sekmesinin adını değiştirir; kitle, düğme ve ton aynı kalır", () => {
    const admin = modeCopy("note", "admin", "admin");
    const agent = modeCopy("note", "admin", "agent");
    expect({ ...admin, label: "" }).toEqual({ ...agent, label: "" });
    expect(admin.label).not.toBe(agent.label);
    expect(modeCopy("reply", "team", "admin")).toEqual(modeCopy("reply", "team", "agent"));
  });
});

describe("modeAnnouncement", () => {
  it("modu ve kimin göreceğini söyler", () => {
    expect(modeAnnouncement("note")).toContain("yalnız ekip görür");
    expect(modeAnnouncement("note", "admin")).toContain("yalnız yönetici görür");
    expect(modeAnnouncement("note")).toContain("müşteriye gitmez");
    expect(modeAnnouncement("reply")).toContain("müşteriye gider");
  });
});

describe("replyToolsShown", () => {
  it("hazır yanıt / ses / dosya yalnız yanıt modunda", () => {
    expect(replyToolsShown("reply")).toBe(true);
    expect(replyToolsShown("note")).toBe(false);
  });
});

describe("canSubmit", () => {
  const base: SubmitInput = {
    mode: "note",
    text: "metin",
    busy: false,
    offline: false,
    canWriteNote: true,
    engaged: false,
    sending: false,
  };

  it("not: müdahale ve gönderim kapısı gerekmez, yazma yetkisi gerekir", () => {
    expect(canSubmit(base)).toBe(true);
    expect(canSubmit({ ...base, canWriteNote: false })).toBe(false);
  });

  it("boş, meşgul, çevrimdışı veya sınırı aşan metin gönderilmez", () => {
    expect(canSubmit({ ...base, text: "   " })).toBe(false);
    expect(canSubmit({ ...base, busy: true })).toBe(false);
    expect(canSubmit({ ...base, offline: true })).toBe(false);
    expect(canSubmit({ ...base, text: "a".repeat(NOTE_MAX + 1) })).toBe(false);
  });

  it("yanıt: müdahale ve açık gönderim kapısı şart; not yetkisi aranmaz", () => {
    const reply = { ...base, mode: "reply" as const, canWriteNote: false };
    expect(canSubmit(reply)).toBe(false);
    expect(canSubmit({ ...reply, engaged: true })).toBe(false);
    expect(canSubmit({ ...reply, engaged: true, sending: true })).toBe(true);
  });
});

describe("isSubmitKey", () => {
  it("yanıt: Enter gönderir; Shift/Ctrl+Enter, IME ve tekrar göndermez", () => {
    expect(isSubmitKey("reply", { key: "Enter" })).toBe(true);
    expect(isSubmitKey("reply", { key: "Enter", shiftKey: true })).toBe(false);
    expect(isSubmitKey("reply", { key: "Enter", ctrlKey: true })).toBe(false);
    expect(isSubmitKey("reply", { key: "Enter", isComposing: true })).toBe(false);
    expect(isSubmitKey("reply", { key: "Enter", repeat: true })).toBe(false);
    expect(isSubmitKey("reply", { key: "a" })).toBe(false);
  });

  it("not: yalnız Ctrl/⌘+Enter kaydeder; düz Enter satırdır", () => {
    expect(isSubmitKey("note", { key: "Enter" })).toBe(false);
    expect(isSubmitKey("note", { key: "Enter", ctrlKey: true })).toBe(true);
    expect(isSubmitKey("note", { key: "Enter", metaKey: true })).toBe(true);
    expect(isSubmitKey("note", { key: "Enter", ctrlKey: true, shiftKey: true })).toBe(false);
    expect(isSubmitKey("note", { key: "Enter", ctrlKey: true, repeat: true })).toBe(false);
  });
});

describe("createDraftStore", () => {
  it("her sohbetin her modu ayrı taslak tutar", () => {
    const drafts = createDraftStore();
    drafts.set("a", "note", "not taslağı");
    drafts.set("a", "reply", "yanıt taslağı");
    drafts.set("b", "reply", "başka sohbet");
    expect(drafts.get("a")).toEqual({ note: "not taslağı", reply: "yanıt taslağı" });
    expect(drafts.get("b")).toEqual({ note: "", reply: "başka sohbet" });
    expect(drafts.get("yok")).toEqual({ note: "", reply: "" });
  });

  it("iki taslak da boşalınca kayıt silinir", () => {
    const drafts = createDraftStore();
    drafts.set("a", "note", "x");
    drafts.set("a", "reply", "y");
    drafts.set("a", "note", "");
    expect(drafts.size()).toBe(1);
    drafts.set("a", "reply", "");
    expect(drafts.size()).toBe(0);
  });
});

describe("isComposerRequest", () => {
  it("yalnız bilinen istekleri kabul eder", () => {
    expect(isComposerRequest("note")).toBe(true);
    expect(isComposerRequest("reply")).toBe(true);
    expect(isComposerRequest("canned")).toBe(true);
    expect(isComposerRequest("send")).toBe(false);
    expect(isComposerRequest(null)).toBe(false);
  });
});

describe("replyGate (ADR-021)", () => {
  it("yönetici müdahale etmeden izlemededir; danışmanda müdahale adımı yoktur", () => {
    expect(replyGate({ isAdmin: true, engaged: false, sending: true })).toBe("monitor");
    expect(replyGate({ isAdmin: false, engaged: true, sending: true })).toBe("open");
  });
  it("gönderim kapalıyken danışman yönetici açana kadar bekler, yönetici yeniden açabilir", () => {
    expect(replyGate({ isAdmin: false, engaged: true, sending: false })).toBe("closed_agent");
    expect(replyGate({ isAdmin: true, engaged: true, sending: false })).toBe("closed_admin");
  });
});
