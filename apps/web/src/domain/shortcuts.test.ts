import { describe, expect, it } from "vitest";

import { navFor } from "../components/shell/nav";
import {
  appKeyAction,
  GOTO_KEYS,
  G_TIMEOUT_MS,
  globalKeyAction,
  isMacPlatform,
  isPaletteKey,
  isTextEntry,
  listKeyAction,
  modKeyLabel,
  readShortcutsOn,
  shortcutGroups,
  shortcutsPrefValue,
  stepIndex,
  viewAllowed,
  type AppKeyState,
  type KeyTarget,
} from "./shortcuts";

const body: KeyTarget = { tagName: "BODY" };
const key = (k: string, target: KeyTarget = body, extra = {}) => ({ key: k, target, ...extra });

describe("appKeyAction", () => {
  const st: AppKeyState = { enabled: true, role: "admin", pendingG: null, now: 10_000 };

  it("? yardım, / hazır yanıt (Shift ile de: Türkçe klavye), N not, R yanıt", () => {
    expect(appKeyAction(key("?", body, { shiftKey: true }), st).action).toEqual({ type: "help" });
    expect(appKeyAction(key("/"), st).action).toEqual({ type: "composer", mode: "canned" });
    expect(appKeyAction(key("/", body, { shiftKey: true }), st).action).toEqual({
      type: "composer",
      mode: "canned",
    });
    expect(appKeyAction(key("n"), st).action).toEqual({ type: "composer", mode: "note" });
    expect(appKeyAction(key("R"), st).action).toEqual({ type: "composer", mode: "reply" });
    expect(appKeyAction(key("n", body, { shiftKey: true }), st).consumed).toBe(false);
  });

  it("G + harf sayfaya gider; süre dolunca dizi biter", () => {
    const g = appKeyAction(key("g"), st);
    expect(g).toEqual({ action: null, pendingG: 10_000, consumed: true });
    expect(appKeyAction(key("t"), { ...st, pendingG: 10_000, now: 10_500 }).action).toEqual({
      type: "goto",
      view: "follow",
    });
    // G sonrası K: Kullanıcılar (J/K'nın "önceki" eylemi tüketilir).
    expect(appKeyAction(key("k"), { ...st, pendingG: 10_000, now: 10_500 })).toEqual({
      action: { type: "goto", view: "users" },
      pendingG: null,
      consumed: true,
    });
    const late = { ...st, pendingG: 10_000, now: 10_000 + G_TIMEOUT_MS + 1 };
    expect(appKeyAction(key("k"), late).consumed).toBe(false);
  });

  it("G sonrası tanınmayan harf tüketilmez (J listeye kalır)", () => {
    expect(appKeyAction(key("j"), { ...st, pendingG: 10_000 })).toEqual({
      action: null,
      pendingG: null,
      consumed: false,
    });
  });

  it("danışman yönetici sayfasına G ile gidemez", () => {
    expect(viewAllowed("users", "agent")).toBe(false);
    expect(viewAllowed("users", "admin")).toBe(true);
    expect(viewAllowed("reports", "agent")).toBe(false);
    expect(viewAllowed("reports", "admin")).toBe(true);
    const agent = { ...st, role: "agent" as const, pendingG: 10_000 };
    expect(appKeyAction(key("k"), agent).action).toBeNull();
  });

  it("metin alanında, iletişim kutusunda, değiştiriciyle ve kapalıyken çalışmaz", () => {
    expect(appKeyAction(key("n", { tagName: "TEXTAREA" }), st).consumed).toBe(false);
    expect(appKeyAction(key("?", { tagName: "INPUT", type: "search" }), st).consumed).toBe(false);
    expect(appKeyAction(key("n", { tagName: "DIV", inDialog: true }), st).consumed).toBe(false);
    expect(appKeyAction(key("n", body, { ctrlKey: true }), st).consumed).toBe(false);
    expect(appKeyAction(key("n", body, { isComposing: true }), st).consumed).toBe(false);
    expect(appKeyAction(key("n"), { ...st, enabled: false }).consumed).toBe(false);
    expect(appKeyAction(key("Enter"), st).consumed).toBe(false);
  });
});

describe("isPaletteKey", () => {
  it("Ctrl+K ve ⌘K; Alt/Shift veya ikisi birden değil", () => {
    expect(isPaletteKey({ key: "k", ctrlKey: true })).toBe(true);
    expect(isPaletteKey({ key: "K", metaKey: true })).toBe(true);
    expect(isPaletteKey({ key: "k" })).toBe(false);
    expect(isPaletteKey({ key: "k", ctrlKey: true, metaKey: true })).toBe(false);
    expect(isPaletteKey({ key: "k", ctrlKey: true, shiftKey: true })).toBe(false);
    expect(isPaletteKey({ key: "k", ctrlKey: true, altKey: true })).toBe(false);
  });
});

describe("platform etiketi", () => {
  it("Apple'da ⌘, diğerlerinde Ctrl", () => {
    expect(isMacPlatform("MacIntel")).toBe(true);
    expect(isMacPlatform("macOS")).toBe(true);
    expect(isMacPlatform("Win32")).toBe(false);
    expect(isMacPlatform(undefined)).toBe(false);
    expect(modKeyLabel(true)).toBe("⌘");
    expect(modKeyLabel(false)).toBe("Ctrl");
    const palette = shortcutGroups(false)[0]!.items[0]!;
    expect(palette.keys).toEqual(["Ctrl", "K"]);
    expect(palette.single).toBe(false);
  });

  it("yardım listesi tek tuş kısayollarını işaretler", () => {
    const singles = shortcutGroups(true)
      .flatMap((g) => g.items)
      .filter((i) => i.single)
      .map((i) => i.keys.join("+"));
    expect(singles).toEqual(expect.arrayContaining(["?", "J", "K", "N", "R", "/", "G+I"]));
  });
});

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

describe("ayarlar sayfası rolü", () => {
  it("ayarlar yalnız yöneticidir", () => {
    expect(viewAllowed("settings", "agent")).toBe(false);
    expect(viewAllowed("settings", "admin")).toBe(true);
  });
});

describe("sayfa kısayolları yan menüyle tutarlı (dilim 8)", () => {
  it("her yan menü öğesinin G + harf kısayolu var ve harfler benzersiz", () => {
    for (const role of ["admin", "agent"] as const) {
      for (const n of navFor(role)) {
        expect(
          GOTO_KEYS.some((g) => g.view === n.view),
          `${role}:${n.view}`,
        ).toBe(true);
      }
    }
    const letters = GOTO_KEYS.map((g) => g.key);
    expect(new Set(letters).size).toBe(letters.length);
  });
  it("yardım penceresi yalnız rolün gidebileceği sayfaları listeler", () => {
    const pages = (role: "admin" | "agent") =>
      shortcutGroups(false, role)
        .find((g) => g.title === "Sayfalar")!
        .items.map((i) => i.label);
    expect(pages("agent")).toEqual(["Gelen kutusu", "Hattım"]);
    expect(pages("admin")).not.toContain("Hattım");
    expect(pages("admin")).toContain("Raporlar");
    expect(pages("admin")).toContain("Ayarlar");
  });
});
