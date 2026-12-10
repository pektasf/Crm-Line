import { describe, expect, it } from "vitest";

import type { UserActivityView } from "../../../sandbox/src/activity-types.js";
import { ago, shortDuration, sortActivity } from "./activity.js";

const NOW = Date.parse("2026-01-01T12:00:00Z");
const row = (name: string, over: Partial<UserActivityView> = {}) =>
  ({ name, suspended: false, longestWaitingSince: null, ...over }) as UserActivityView;

describe("kullanıcı takibi görünümü", () => {
  it("son görülmeyi okunur yazar", () => {
    const at = (min: number) => new Date(NOW - min * 60_000).toISOString();
    expect(ago(null, NOW)).toBe("—");
    expect(ago(at(0), NOW)).toBe("az önce");
    expect(ago(at(5), NOW)).toBe("5 dk önce");
    expect(ago(at(180), NOW)).toBe("3 sa önce");
    expect(ago(at(60 * 72), NOW)).toBe("3 gün önce");
    expect(ago(at(-10), NOW)).toBe("az önce");
  });

  it("süreyi kısa yazar", () => {
    expect(shortDuration(null)).toBe("—");
    expect(shortDuration(45)).toBe("45 sn");
    expect(shortDuration(300)).toBe("5 dk");
    expect(shortDuration(3900)).toBe("1 sa 5 dk");
  });

  it("en uzun bekleyen önde, askıdakiler sonda", () => {
    const rows = [
      row("Ayşe"),
      row("Burak", { longestWaitingSince: "2026-01-01T11:00:00Z" }),
      row("Cem", { longestWaitingSince: "2026-01-01T09:00:00Z" }),
      row("Deniz", { suspended: true, longestWaitingSince: "2026-01-01T01:00:00Z" }),
    ];
    expect(sortActivity(rows).map((r) => r.name)).toEqual(["Cem", "Burak", "Ayşe", "Deniz"]);
  });
});
