import { describe, expect, it } from "vitest";

import {
  globalKeyAction,
  isTextEntry,
  listKeyAction,
  readShortcutsOn,
  shortcutsPrefValue,
  stepIndex,
  type KeyTarget,
} from "./shortcuts";

const body: KeyTarget = { tagName: "BODY" };
const key = (k: string, target: KeyTarget = body, extra = {}) => ({ key: k, target, ...extra });

describe("listKeyAction", () => {
  it("ok, Home/End ve Enter/Boşluk tuşlarını eşler", () => {
    expect(listKeyAction("ArrowDown")).toBe("next");
    expect(listKeyAction("ArrowUp")).toBe("prev");
    expect(listKeyAction("Home")).toBe("first");
    expect(listKeyAction("End")).toBe("last");
    expect(listKeyAction("Enter")).toBe("open");
    expect(listKeyAction(" ")).toBe("open");
    expect(listKeyAction("a")).toBeNull();
  });
});

describe("globalKeyAction", () => {
  it("J sonraki, K önceki; büyük harf (Caps Lock) da çalışır", () => {
    expect(globalKeyAction(key("j"), true)).toBe("next");
    expect(globalKeyAction(key("k"), true)).toBe("prev");
    expect(globalKeyAction(key("J"), true)).toBe("next");
    expect(globalKeyAction(key("x"), true)).toBeNull();
  });

  it("metin alanında, açılır listede ve iletişim kutusunda devre dışıdır", () => {
    for (const target of [
      { tagName: "TEXTAREA" },
      { tagName: "INPUT", type: "search" },
      { tagName: "INPUT" },
      { tagName: "SELECT" },
      { tagName: "DIV", isContentEditable: true },
      { tagName: "DIV", role: "combobox" },
      { tagName: "BUTTON", inDialog: true },
    ]) {
      expect(globalKeyAction(key("j", target), true)).toBeNull();
    }
  });

  it("düğme, onay kutusu ve liste satırında çalışır", () => {
    expect(globalKeyAction(key("j", { tagName: "BUTTON" }), true)).toBe("next");
    expect(globalKeyAction(key("j", { tagName: "INPUT", type: "checkbox" }), true)).toBe("next");
    expect(globalKeyAction(key("k", { tagName: "DIV", role: "option" }), true)).toBe("prev");
  });

  it("değiştirici tuşla, IME bileşiminde ve tercih kapalıyken çalışmaz", () => {
    expect(globalKeyAction(key("j", body, { ctrlKey: true }), true)).toBeNull();
    expect(globalKeyAction(key("j", body, { metaKey: true }), true)).toBeNull();
    expect(globalKeyAction(key("j", body, { altKey: true }), true)).toBeNull();
    expect(globalKeyAction(key("j", body, { shiftKey: true }), true)).toBeNull();
    expect(globalKeyAction(key("j", body, { isComposing: true }), true)).toBeNull();
    expect(globalKeyAction(key("j"), false)).toBeNull();
  });
});

describe("isTextEntry", () => {
  it("metin girişi olmayan input türlerini ayırır", () => {
    expect(isTextEntry({ tagName: "input", type: "radio" })).toBe(false);
    expect(isTextEntry({ tagName: "input", type: "email" })).toBe(true);
    expect(isTextEntry({ tagName: "A" })).toBe(false);
  });
});

describe("stepIndex (sınırda dolanma yok)", () => {
  it("ortada bir adım ilerler/geriler", () => {
    expect(stepIndex(1, 5, "next")).toBe(2);
    expect(stepIndex(1, 5, "prev")).toBe(0);
  });

  it("sınırda yerinde kalır", () => {
    expect(stepIndex(4, 5, "next")).toBe(4);
    expect(stepIndex(0, 5, "prev")).toBe(0);
  });

  it("seçili yoksa sonraki ilk, önceki son satırdır; geçersiz dizin seçili yok sayılır", () => {
    expect(stepIndex(-1, 5, "next")).toBe(0);
    expect(stepIndex(-1, 5, "prev")).toBe(4);
    expect(stepIndex(9, 5, "next")).toBe(0);
  });

  it("Home/End uçlara gider; open dizini değiştirmez; boş listede -1", () => {
    expect(stepIndex(2, 5, "first")).toBe(0);
    expect(stepIndex(2, 5, "last")).toBe(4);
    expect(stepIndex(2, 5, "open")).toBe(2);
    expect(stepIndex(0, 0, "next")).toBe(-1);
  });
});

describe("kısayol tercihi", () => {
  it("kayıt yoksa açık, yalnız '0' kapalı", () => {
    expect(readShortcutsOn(null)).toBe(true);
    expect(readShortcutsOn("1")).toBe(true);
    expect(readShortcutsOn("0")).toBe(false);
    expect(shortcutsPrefValue(false)).toBe("0");
    expect(shortcutsPrefValue(true)).toBe("1");
  });
});
