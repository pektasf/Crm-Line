import { describe, expect, it } from "vitest";

import {
  anchoredScrollTop,
  filterLines,
  lineHealth,
  lineStatusTone,
  railBadges,
  readDensity,
  readLinesView,
  readRailOpen,
} from "./shell";

const line = (status: string) => ({ id: status, name: "Deneme hattı", userId: null, status });

describe("lineHealth", () => {
  it("yalnız WORKING durumunu çevrimiçi sayar", () => {
    expect(lineHealth([line("WORKING"), line("SCAN_QR_CODE"), line("WORKING")])).toEqual({
      online: 2,
      total: 3,
      level: "partial",
    });
  });

  it("hepsi çevrimiçiyse ok, hiçbiri değilse down, hat yoksa none", () => {
    expect(lineHealth([line("WORKING")]).level).toBe("ok");
    expect(lineHealth([line("STOPPED"), line("FAILED")]).level).toBe("down");
    expect(lineHealth([])).toEqual({ online: 0, total: 0, level: "none" });
  });
});

describe("readRailOpen", () => {
  it("yalnız açıkça kaydedilmiş '1' değerini genişlemiş sayar", () => {
    expect(readRailOpen("1")).toBe(true);
    expect(readRailOpen("0")).toBe(false);
    expect(readRailOpen(null)).toBe(false);
    expect(readRailOpen("evet")).toBe(false);
  });
});

describe("railBadges", () => {
  it("okunmamış ve bekleyen sohbeti, bağlı olmayan hattı sayar", () => {
    const chats = [
      { unread: 2, waitingSince: "2026-01-01T10:00:00Z" },
      { unread: 0, waitingSince: null },
      { unread: 1, waitingSince: null },
    ];
    expect(railBadges(chats, [line("WORKING"), line("SCAN_QR_CODE"), line("FAILED")])).toEqual({
      unread: 2,
      waiting: 1,
      lineAlerts: 2,
    });
    expect(railBadges([], [])).toEqual({ unread: 0, waiting: 0, lineAlerts: 0 });
  });
});

describe("lineStatusTone", () => {
  it("her hat durumuna ton ve ikon verir; bilinmeyen durum uyarıdır", () => {
    expect(lineStatusTone("WORKING")).toEqual({ tone: "ok", icon: "check" });
    expect(lineStatusTone("SCAN_QR_CODE")).toEqual({ tone: "caution", icon: "qr" });
    expect(lineStatusTone("STARTING")).toEqual({ tone: "info", icon: "refresh" });
    expect(lineStatusTone("STOPPED").tone).toBe("neutral");
    expect(lineStatusTone("NONE").tone).toBe("neutral");
    expect(lineStatusTone("FAILED")).toEqual({ tone: "warn", icon: "alert" });
    expect(lineStatusTone("UNREACHABLE").tone).toBe("warn");
    expect(lineStatusTone("ERROR_500").tone).toBe("warn");
  });
});

describe("tercihler", () => {
  it("yoğunluk varsayılanı sıkı, görünüm varsayılanı tablo", () => {
    expect(readDensity(null)).toBe("compact");
    expect(readDensity("comfy")).toBe("comfy");
    expect(readDensity("x")).toBe("compact");
    expect(readLinesView(null)).toBe("table");
    expect(readLinesView("cards")).toBe("cards");
  });
});

describe("filterLines", () => {
  const lines = [
    { id: "a", name: "İstanbul Hattı", userId: "u1", status: "WORKING" },
    { id: "b", name: "Deneme B", userId: "u2", status: "SCAN_QR_CODE" },
    { id: "c", name: "Deneme C", userId: null, status: "FAILED" },
  ];
  const names: Record<string, string> = { u1: "Uydurma Işık", u2: "Uydurma Kişi" };
  const userName = (id: string | null) => (id ? (names[id] ?? "") : "");

  it("durum süzgeci bağlı ve dikkat isteyenleri ayırır", () => {
    expect(filterLines(lines, "all", "", userName)).toHaveLength(3);
    expect(filterLines(lines, "ok", "", userName).map((l) => l.id)).toEqual(["a"]);
    expect(filterLines(lines, "attention", "", userName).map((l) => l.id)).toEqual(["b", "c"]);
  });

  it("hat ve kullanıcı adında Türkçe küçük harfle arar", () => {
    expect(filterLines(lines, "all", "istanbul", userName).map((l) => l.id)).toEqual(["a"]);
    expect(filterLines(lines, "all", "ışık", userName).map((l) => l.id)).toEqual(["a"]);
    expect(filterLines(lines, "all", "kişi", userName).map((l) => l.id)).toEqual(["b"]);
    expect(filterLines(lines, "attention", "deneme", userName)).toHaveLength(2);
  });
});

describe("anchoredScrollTop (bant gelip gidince içerik yerinde kalır)", () => {
  it("kaydırılmış sayfada bant yüksekliği kadar kaydırır", () => {
    expect(anchoredScrollTop(300, 36)).toBe(336);
    expect(anchoredScrollTop(300, -36)).toBe(264);
  });

  it("en üstte ve değişiklik yokken dokunmaz", () => {
    expect(anchoredScrollTop(0, 36)).toBe(0);
    expect(anchoredScrollTop(120, 0)).toBe(120);
  });

  it("negatife inmez", () => {
    expect(anchoredScrollTop(20, -36)).toBe(0);
  });
});
