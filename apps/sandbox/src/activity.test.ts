import { describe, expect, it } from "vitest";

import { buildActivity, createPresence, type Person } from "./activity.js";

const person = (id: string, over: Partial<Person> = {}): Person => ({
  id,
  name: `Kişi ${id}`,
  email: `${id}@example.invalid`,
  role: "agent",
  suspended: false,
  lastLoginAt: null,
  lastActionAt: null,
  ...over,
});

describe("kullanıcı takibi", () => {
  it("kişiyi hattıyla eşler; bekleme, sayı ve yanıt süresini hesaplar", () => {
    const [a, b] = buildActivity({
      people: [person("a"), person("b")],
      lines: [
        { id: "ha", userId: "a" },
        { id: "hb", userId: "b" },
      ],
      statuses: new Map([
        ["ha", "WORKING"],
        ["hb", "FAILED"],
      ]),
      waiting: new Map([
        ["ha", [new Date("2026-01-01T11:00:00Z"), new Date("2026-01-01T09:00:00Z")]],
      ]),
      open: new Map([["ha", 7]]),
      today: new Map([["ha", { sent: 4, received: 9 }]]),
      response: new Map([["ha", 311.6]]),
    });
    expect(a).toMatchObject({
      lineId: "ha",
      lineStatus: "WORKING",
      openChats: 7,
      waitingChats: 2,
      longestWaitingSince: "2026-01-01T09:00:00.000Z",
      sentToday: 4,
      receivedToday: 9,
      avgFirstResponseSec: 312,
    });
    expect(b).toMatchObject({
      lineStatus: "FAILED",
      openChats: 0,
      waitingChats: 0,
      longestWaitingSince: null,
      sentToday: 0,
      avgFirstResponseSec: null,
    });
  });

  it("hattı olmayan kullanıcıda her şey boş; mesaj metni alanı yoktur", () => {
    const [x] = buildActivity({
      people: [person("x", { role: "admin" })],
      lines: [],
      statuses: new Map(),
      waiting: new Map(),
      open: new Map(),
      today: new Map(),
      response: new Map(),
    });
    expect(x).toMatchObject({ lineId: null, lineStatus: null, waitingChats: 0 });
    expect(Object.keys(x!).some((k) => /text|body|content|preview/i.test(k))).toBe(false);
  });

  it("son görülme: giriş, işlem ve bellekteki isteğin en yenisi", () => {
    const presence = createPresence(() => new Date("2026-01-01T12:00:00Z"));
    presence.touch("a");
    const base = {
      lines: [],
      statuses: new Map<string, string>(),
      waiting: new Map<string, Date[]>(),
      open: new Map<string, number>(),
      today: new Map(),
      response: new Map<string, number>(),
    };
    const people = [
      person("a", { lastLoginAt: new Date("2026-01-01T08:00:00Z") }),
      person("c", {
        lastLoginAt: new Date("2026-01-01T08:00:00Z"),
        lastActionAt: new Date("2026-01-01T09:30:00Z"),
      }),
    ];
    const [a, c] = buildActivity({ ...base, people, presence });
    expect(a).toMatchObject({
      lastLoginAt: "2026-01-01T08:00:00.000Z",
      lastSeenAt: "2026-01-01T12:00:00.000Z",
    });
    expect(c!.lastSeenAt).toBe("2026-01-01T09:30:00.000Z");
  });
});
