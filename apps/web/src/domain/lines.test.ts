import { describe, expect, it } from "vitest";

import { LIMITS } from "../../../sandbox/src/sender.js";
import { LINE_STATUS } from "./inbox";
import {
  archiveFailure,
  archiveOutcome,
  barPercent,
  formatDay,
  LINE_STATUS_HELP,
  lineRemovable,
  MAIN_LINE_REASON,
  NEW_LINE_BLOCK_TEXT,
  newLineBlock,
  SENDING_RULES,
  sendingRulesText,
  formatGap,
  lastGaps,
  limitFor,
  limitTone,
  ownerLabel,
  usageText,
} from "./lines";

describe("barPercent", () => {
  it("oranı 0-100 arasına kırpar ve tam sayıya yuvarlar", () => {
    expect(barPercent(62, 100)).toBe(62);
    expect(barPercent(1, 3)).toBe(33);
    expect(barPercent(150, 100)).toBe(100);
    expect(barPercent(-5, 100)).toBe(0);
  });

  it("sınır sıfır ya da geçersizse 0 döner", () => {
    expect(barPercent(5, 0)).toBe(0);
    expect(barPercent(Number.NaN, 100)).toBe(0);
  });
});

describe("limitTone", () => {
  it("%80 altı nötr, %80-99 dikkat, %100 ve üstü kritik", () => {
    expect(limitTone(79, 100)).toBe("neutral");
    expect(limitTone(80, 100)).toBe("caution");
    expect(limitTone(99, 100)).toBe("caution");
    expect(limitTone(100, 100)).toBe("danger");
    expect(limitTone(120, 100)).toBe("danger");
  });

  it("sınır sıfırsa kritik sayılır (hiç gönderim hakkı yok)", () => {
    expect(limitTone(0, 0)).toBe("danger");
  });
});

describe("usageText", () => {
  it("'62 / 100' biçiminde yazar", () => {
    expect(usageText(62, 100)).toBe("62 / 100");
    expect(usageText(0, 100)).toBe("0 / 100");
  });
});

describe("limitFor", () => {
  const view = {
    limits: { perHour: 30, perDay: 100, minGapMs: 3000, maxLength: 4096 },
    enabled: true,
    lines: [
      {
        lineId: "a",
        sentLastHour: 1,
        sentLast24h: 62,
        remainingHour: 29,
        remainingDay: 38,
        nextSlotAt: null,
      },
    ],
  };

  it("hattın satırını ve günlük sınırı verir", () => {
    expect(limitFor(view, "a")).toEqual({ sent: 62, limit: 100 });
  });

  it("uç yoksa ya da hat listede değilse null döner", () => {
    expect(limitFor(null, "a")).toBeNull();
    expect(limitFor(view, "b")).toBeNull();
  });
});

describe("ownerLabel", () => {
  it("kullanıcısız hat 'Ortak hat' olur, bağlantı yoktur", () => {
    expect(ownerLabel(null, () => "")).toEqual({ shared: true, name: "Ortak hat" });
  });

  it("kullanıcı adı çözülemezse 'Kullanıcı yok' yerine kimlik uydurulmaz", () => {
    expect(ownerLabel("u1", () => "Uydurma Kişi 1")).toEqual({
      shared: false,
      name: "Uydurma Kişi 1",
    });
    expect(ownerLabel("u1", () => "")).toEqual({ shared: false, name: "Kullanıcı" });
  });
});

describe("lastGaps", () => {
  it("en yeni 3 aralığı yeniden eskiye sıralar", () => {
    const gaps = [
      { from: "2026-12-01T08:00:00Z", to: "2026-12-01T08:10:00Z", kind: "line" as const },
      { from: "2026-12-04T08:00:00Z", to: null, kind: "panel" as const },
      { from: "2026-12-02T08:00:00Z", to: "2026-12-02T08:10:00Z", kind: "line" as const },
      { from: "2026-12-03T08:00:00Z", to: "2026-12-03T08:10:00Z", kind: "line" as const },
    ];
    expect(lastGaps(gaps).map((g) => g.from)).toEqual([
      "2026-12-04T08:00:00Z",
      "2026-12-03T08:00:00Z",
      "2026-12-02T08:00:00Z",
    ]);
  });
});

describe("formatGap", () => {
  it("İstanbul saatiyle 'gün ay saat' yazar; aynı günde bitişte yalnız saat", () => {
    const g = formatGap({
      from: "2026-12-11T07:20:00Z",
      to: "2026-12-11T07:45:00Z",
      kind: "line",
    });
    expect(g).toEqual({ from: "11 Ara 10:20", to: "10:45", kind: "hat", ongoing: false });
  });

  it("farklı günde bitişe de tarih ekler", () => {
    const g = formatGap({
      from: "2026-12-10T21:30:00Z",
      to: "2026-12-11T07:45:00Z",
      kind: "panel",
    });
    expect(g).toEqual({ from: "11 Ara 00:30", to: "10:45", kind: "panel", ongoing: false });
    const h = formatGap({ from: "2026-12-09T10:00:00Z", to: "2026-12-11T07:45:00Z", kind: "line" });
    expect(h.to).toBe("11 Ara 10:45");
  });

  it("bitişi yoksa süren aralıktır", () => {
    const g = formatGap({ from: "2026-12-11T07:20:00Z", to: null, kind: "line" });
    expect(g).toEqual({ from: "11 Ara 10:20", to: null, kind: "hat", ongoing: true });
  });
});

describe("Hatlar açıklamaları (K45)", () => {
  it("her hat durumu etiketiyle ve açıklamasıyla listelenir", () => {
    expect(LINE_STATUS_HELP.map((h) => h.status).sort()).toEqual(Object.keys(LINE_STATUS).sort());
    for (const h of LINE_STATUS_HELP) {
      expect(h.label).toBe(LINE_STATUS[h.status]);
      expect(h.text.length).toBeGreaterThan(10);
    }
  });

  it("gönderim kuralı metni kapının sabitinden gelir", () => {
    expect(SENDING_RULES).toEqual({ perHour: 30, perDay: 100, minGapSec: 3, maxLength: 2000 });
    expect(SENDING_RULES.perDay).toBe(LIMITS.perDay);
    expect(sendingRulesText()).toContain("saatte en çok 30");
    expect(sendingRulesText()).toContain("son 24 saatte en çok 100");
    expect(sendingRulesText()).not.toMatch(/kota/i);
  });

  const u = (id: string) => ({
    id,
    email: `${id}@example.invalid`,
    name: id,
    role: "agent" as const,
  });

  it("yeni hat: her kullanıcıya bir hat; boş kullanıcı yoksa neden yazılır", () => {
    const lines = [{ userId: "a" }, { userId: null }];
    expect(
      newLineBlock({ users: [u("a"), u("b")], usersFailed: false, lines, offline: false }),
    ).toMatchObject({ block: null, free: [{ id: "b" }] });
    expect(newLineBlock({ users: [u("a")], usersFailed: false, lines, offline: false }).block).toBe(
      "no_free_user",
    );
    expect(newLineBlock({ users: null, usersFailed: false, lines, offline: false }).block).toBe(
      "loading",
    );
    expect(newLineBlock({ users: null, usersFailed: true, lines, offline: false }).block).toBe(
      "users_failed",
    );
    expect(newLineBlock({ users: [u("b")], usersFailed: false, lines, offline: true }).block).toBe(
      "offline",
    );
    expect(NEW_LINE_BLOCK_TEXT.no_free_user).toContain("en çok bir hat");
  });

  it("ortak hat kaldırılamaz, kullanıcı hattı kaldırılır", () => {
    expect(lineRemovable({ userId: null })).toBe(false);
    expect(lineRemovable({ userId: "a" })).toBe(true);
    expect(archiveFailure("main_line")).toBe(MAIN_LINE_REASON);
    expect(archiveFailure("not_found")).toMatch(/bulunamadı/);
    expect(archiveFailure(undefined)).toMatch(/kaldırılamadı/);
  });

  it("kaldırma sonucu: sohbet sayısı ve kapatılamayan oturum açıkça yazılır", () => {
    expect(archiveOutcome("Uydurma Kişi 1", { chats: 2, sessionClosed: true })).toEqual({
      text: 'Uydurma Kişi 1 hattı kaldırıldı. 2 sohbet silinmedi; "Kaldırılan hatlar" listesinde duruyor.',
      needsAction: false,
    });
    expect(archiveOutcome("X", { chats: 0, sessionClosed: true }).text).toMatch(/tamamen çıktı/);
    const open = archiveOutcome("X", { chats: 0, sessionClosed: false });
    expect(open.needsAction).toBe(true);
    expect(open.text).toMatch(/Bağlı cihazlar/);
  });

  it("kaldırılma günü İstanbul saatine göre yazılır", () => {
    expect(formatDay("2026-12-10T22:30:00.000Z")).toBe("11 Ara 2026");
  });
});
