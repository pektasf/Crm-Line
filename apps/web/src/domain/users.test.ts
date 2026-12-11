import { describe, expect, it } from "vitest";

import type { UserActivityView } from "../../../sandbox/src/activity-types.js";
import {
  FOLLOW_USERS_LIMIT,
  filterUsers,
  limitStaff,
  stubActivity,
  userCounts,
  userSummary,
} from "./users.js";

const user = (over: Partial<UserActivityView>): UserActivityView => ({
  id: "u",
  name: "Uydurma Kişi",
  email: "kisi@example.test",
  role: "agent",
  suspended: false,
  lineId: null,
  lineStatus: null,
  lastLoginAt: null,
  lastSeenAt: null,
  openChats: 0,
  waitingChats: 0,
  longestWaitingSince: null,
  sentToday: 0,
  receivedToday: 0,
  avgFirstResponseSec: null,
  ...over,
});

const rows = [
  user({ id: "1", name: "Işıl Uydurma", email: "isil@example.test", role: "admin" }),
  user({ id: "2", name: "Uydurma Kişi 2", email: "iki@example.test", waitingChats: 2 }),
  user({ id: "3", name: "Uydurma Kişi 3", email: "uc@example.test", suspended: true }),
];

describe("filterUsers", () => {
  it("sekmeye göre süzer; yönetici ve danışman askıdakileri de içerir", () => {
    expect(filterUsers(rows, "all", "").map((u) => u.id)).toEqual(["1", "2", "3"]);
    expect(filterUsers(rows, "admin", "").map((u) => u.id)).toEqual(["1"]);
    expect(filterUsers(rows, "agent", "").map((u) => u.id)).toEqual(["2", "3"]);
    expect(filterUsers(rows, "suspended", "").map((u) => u.id)).toEqual(["3"]);
  });

  it("ad ya da e-postada Türkçe küçük harfle arar (I/ı, İ/i)", () => {
    expect(filterUsers(rows, "all", "IŞIL").map((u) => u.id)).toEqual(["1"]);
    expect(filterUsers(rows, "all", " ISIL@").map((u) => u.id)).toEqual([]);
    expect(filterUsers(rows, "all", "ıŞıl").map((u) => u.id)).toEqual(["1"]);
    expect(filterUsers(rows, "all", "uc@EXAMPLE").map((u) => u.id)).toEqual(["3"]);
  });

  it("sekme ile aramayı birlikte uygular", () => {
    expect(filterUsers(rows, "suspended", "kişi 2")).toEqual([]);
  });
});

describe("userCounts", () => {
  it("süzgeçten önceki kümeden sayar", () => {
    expect(userCounts(rows)).toEqual({ all: 3, admin: 1, agent: 2, suspended: 1 });
  });
});

describe("userSummary", () => {
  it("etkin, askıda ve tüm kullanıcıların toplam bekleyenini verir", () => {
    const more = [...rows, user({ id: "4", suspended: true, waitingChats: 5 })];
    expect(userSummary(more)).toEqual({ active: 2, suspended: 2, waiting: 7 });
  });
});

describe("limitStaff", () => {
  it("en çok FOLLOW_USERS_LIMIT satır verir ve fazlayı bildirir", () => {
    const many = Array.from({ length: FOLLOW_USERS_LIMIT + 3 }, (_, i) => user({ id: String(i) }));
    const out = limitStaff(many);
    expect(out.shown).toHaveLength(FOLLOW_USERS_LIMIT);
    expect(out.hidden).toBe(3);
    expect(limitStaff(many.slice(0, 2))).toEqual({ shown: many.slice(0, 2), hidden: 0 });
  });
});

describe("stubActivity", () => {
  it("kullanıcıdan etkin ve etkinliksiz satır kurar", () => {
    const stub = stubActivity({
      id: "9",
      name: "Uydurma Kişi 9",
      email: "dokuz@example.test",
      role: "agent",
    });
    expect(stub).toMatchObject({
      id: "9",
      suspended: false,
      lineId: null,
      avgFirstResponseSec: null,
    });
  });
});
