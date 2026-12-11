import { describe, expect, it } from "vitest";

import {
  anchoredScrollTop,
  createBannerAnchor,
  DETAILS_PREF_KEY,
  filterLines,
  lineHealth,
  lineStatusTone,
  railBadges,
  readDensity,
  readDetailsOpen,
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

describe("readDetailsOpen", () => {
  it("anahtar sabittir ve yalnız '1'/'0' tercihini taşır", () => {
    expect(DETAILS_PREF_KEY).toBe("izgi.details.open");
  });

  it("geçerli '1'/'0' değeri genişlikten bağımsız uygulanır", () => {
    expect(readDetailsOpen("1", true)).toBe(true);
    expect(readDetailsOpen("1", false)).toBe(true);
    expect(readDetailsOpen("0", true)).toBe(false);
    expect(readDetailsOpen("0", false)).toBe(false);
  });

  it("kayıt yoksa (null) genişliğe göre: geniş açık, dar kapalı", () => {
    expect(readDetailsOpen(null, true)).toBe(true);
    expect(readDetailsOpen(null, false)).toBe(false);
  });

  it("bilinmeyen değer genişliğe göre varsayılana düşer", () => {
    for (const v of ["", "true", "evet", " 1", "01"]) {
      expect(readDetailsOpen(v, true)).toBe(true);
      expect(readDetailsOpen(v, false)).toBe(false);
    }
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

/**
 * Tarayıcı kaydırıcısı benzeri: konum [0, içerik − görünür] aralığına kırpılır. Bant gelince
 * görünür yükseklik azalır, gidince artar (alan esnek sütunda).
 */
class FakeScroller {
  private top = 0;
  constructor(
    public scrollHeight: number,
    public clientHeight: number,
  ) {}
  get scrollTop() {
    return this.top;
  }
  set scrollTop(v: number) {
    this.top = Math.min(Math.max(0, v), Math.max(0, this.scrollHeight - this.clientHeight));
  }
  /** Bant yüksekliği değişti: alan daralır/genişler, tarayıcı konumu kırpar. */
  resize(delta: number) {
    this.clientHeight -= delta;
    this.scrollTop = this.top;
  }
  /** Ekrandaki ilk görünen içerik satırının ekran konumu (alanın üstü banta göre iner). */
  contentAt(y: number, bannerHeight: number) {
    return bannerHeight + y - this.top;
  }
}

describe("createBannerAnchor (BannerArea mantığı)", () => {
  it("bant gelince ve gidince kaydırılmış içerik ekranda yerinde kalır", () => {
    const list = new FakeScroller(2000, 600);
    list.scrollTop = 300;
    const anchor = createBannerAnchor(0);
    const before = list.contentAt(500, 0);

    list.resize(37);
    expect(anchor(37, [list])).toBe(37);
    expect(list.scrollTop).toBe(337);
    expect(list.contentAt(500, 37)).toBe(before);

    list.resize(-37);
    expect(anchor(0, [list])).toBe(-37);
    expect(list.scrollTop).toBe(300);
    expect(list.contentAt(500, 0)).toBe(before);
  });

  it("en üstteyken dokunmaz (bant içeriği doğal olarak iter)", () => {
    const page = new FakeScroller(2000, 600);
    const anchor = createBannerAnchor(0);
    page.resize(37);
    anchor(37, [page]);
    expect(page.scrollTop).toBe(0);
  });

  it("en alttayken bant kalkınca tarayıcı kırpmasına rağmen iki kez kaydırmaz", () => {
    const thread = new FakeScroller(2000, 600);
    thread.scrollTop = 1400; // en alt
    const last = new Map<object, number>([[thread, 1400]]);
    const anchor = createBannerAnchor(37, (t) => last.get(t));
    const before = thread.contentAt(1900, 37);
    thread.resize(-37); // görünür 637, tarayıcı 1363'e kırpar
    expect(thread.scrollTop).toBe(1363);
    anchor(0, [thread]);
    expect(thread.scrollTop).toBe(1363);
    expect(thread.contentAt(1900, 0)).toBe(before);
  });

  it("birden çok kaydırıcıyı ayrı ayrı telafi eder; değişiklik yoksa dokunmaz", () => {
    const a = new FakeScroller(3000, 500);
    const b = new FakeScroller(3000, 500);
    a.scrollTop = 100;
    b.scrollTop = 900;
    const anchor = createBannerAnchor(0);
    a.resize(74);
    b.resize(74);
    anchor(74, [a, b]);
    expect([a.scrollTop, b.scrollTop]).toEqual([174, 974]);
    expect(anchor(74, [a, b])).toBe(0);
    expect([a.scrollTop, b.scrollTop]).toEqual([174, 974]);
  });

  it("iki bant art arda gelip giderse toplam sıfırlanır", () => {
    const p = new FakeScroller(5000, 800);
    p.scrollTop = 1000;
    const anchor = createBannerAnchor(0);
    let prev = 0;
    for (const h of [37, 74, 37, 0]) {
      p.resize(h - prev);
      prev = h;
      anchor(h, [p]);
    }
    expect(p.scrollTop).toBe(1000);
  });
});
