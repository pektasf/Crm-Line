import { describe, expect, it } from "vitest";

import type {
  ChatView,
  FirstResponseReportView,
  LineView,
  UserActivityView,
  VolumeReportView,
} from "../services/api";
import {
  LOW_SAMPLE,
  averageFirstResponse,
  barPct,
  dayLabel,
  firstResponseRows,
  lineReport,
  reportKpis,
  staffRows,
  volumeRows,
  waitBuckets,
} from "./reports.js";

const NOW = Date.parse("2026-01-01T12:00:00Z");
const min = (m: number) => new Date(NOW - m * 60_000).toISOString();
const chat = (id: string, lineId: string, waitMin: number | null, unread = 0) =>
  ({ id, lineId, unread, waitingSince: waitMin === null ? null : min(waitMin) }) as ChatView;
const line = (id: string) => ({ id, name: id, userId: null, status: "WORKING" }) as LineView;
const person = (over: Partial<UserActivityView>) =>
  ({
    id: "u",
    name: "Uydurma Kişi",
    suspended: false,
    lineId: "a",
    avgFirstResponseSec: null,
    ...over,
  }) as UserActivityView;

const chats = [
  chat("1", "a", 5, 2),
  chat("2", "a", 15),
  chat("3", "a", 59, 1),
  chat("4", "b", 60),
  chat("5", "b", 300),
  chat("6", "b", null, 4),
];

describe("rapor: bekleme kovaları", () => {
  it("sınırlar 15 ve 60 dk (sunucu eşikleriyle ortak)", () => {
    expect(waitBuckets(chats, NOW)).toEqual({ fresh: 1, late: 2, overdue: 2 });
  });
  it("sohbet yoksa sıfır", () => {
    expect(waitBuckets([], NOW)).toEqual({ fresh: 0, late: 0, overdue: 0 });
  });
});

describe("rapor: KPI", () => {
  it("bekleyen, 1 saati geçen ve okunmamış sohbet sayar", () => {
    expect(reportKpis(chats, [], NOW)).toMatchObject({ waiting: 5, overdue: 2, unread: 3 });
  });
  it("ortalama ilk yanıt: askıdakiler ve verisizler hariç, hiç yoksa null", () => {
    const rows = [
      person({ avgFirstResponseSec: 60 }),
      person({ avgFirstResponseSec: 180 }),
      person({ avgFirstResponseSec: 9999, suspended: true }),
      person({ avgFirstResponseSec: null }),
    ];
    expect(averageFirstResponse(rows)).toBe(120);
    expect(averageFirstResponse([person({})])).toBeNull();
    expect(averageFirstResponse(null)).toBeNull();
  });
});

describe("rapor: çubuk payı", () => {
  it("0–100'e kırpar ve yuvarlar; payda 0 ise 0", () => {
    expect(barPct(1, 3)).toBe(33);
    expect(barPct(5, 3)).toBe(100);
    expect(barPct(-1, 3)).toBe(0);
    expect(barPct(2, 0)).toBe(0);
  });
});

describe("rapor: hat başına", () => {
  it("bekleyen ve okunmamış sayar; en büyük hat 100", () => {
    const rows = lineReport([line("a"), line("b"), line("bos")], chats);
    expect(rows).toMatchObject([
      { id: "a", waiting: 3, unread: 2, pct: 100 },
      { id: "b", waiting: 2, unread: 1, pct: 67 },
      { id: "bos", waiting: 0, unread: 0, pct: 0 },
    ]);
  });
  it("hiç bekleyen yoksa tüm paylar 0", () => {
    expect(lineReport([line("a")], [chat("1", "a", null)])[0]?.pct).toBe(0);
  });
});

describe("rapor: kullanıcı kıyası", () => {
  it("hattı olan etkin kullanıcıları alır, ada göre sıralar", () => {
    const rows = staffRows([
      person({ id: "2", name: "Zeynep" }),
      person({ id: "1", name: "Ayşe" }),
      person({ id: "3", name: "Askıda", suspended: true }),
      person({ id: "4", name: "Hatsız", lineId: null }),
    ]);
    expect(rows.map((r) => r.name)).toEqual(["Ayşe", "Zeynep"]);
  });
});

describe("rapor: günlük hacim", () => {
  const report: VolumeReportView = {
    since: "2026-12-10",
    days: [
      { date: "2026-12-09", received: 0, sent: 0 },
      { date: "2026-12-10", received: 4, sent: 2 },
      { date: "2026-12-11", received: 10, sent: 10 },
    ],
  };
  it("since öncesini veri yok işaretler, 0 saymaz; çubuk en büyük güne göre", () => {
    expect(volumeRows(report)).toMatchObject([
      { date: "2026-12-09", known: false, pct: 0 },
      { date: "2026-12-10", known: true, total: 6, pct: 30 },
      { date: "2026-12-11", known: true, total: 20, pct: 100 },
    ]);
  });
  it("mesaj hiç yoksa tüm günler veri yok", () => {
    expect(volumeRows({ since: null, days: report.days }).every((r) => !r.known)).toBe(true);
  });
  it("gün etiketi", () => {
    expect(dayLabel("2026-12-09")).toBe("9 Ara");
    expect(dayLabel("2026-01-31")).toBe("31 Oca");
  });
});

describe("rapor: ilk yanıt dağılımı", () => {
  const base: FirstResponseReportView = {
    windowDays: 7,
    buckets: { under15m: 6, from15to60m: 3, over60m: 1 },
    total: 10,
    medianSec: 540,
  };
  it("kova payı toplama göre", () => {
    expect(firstResponseRows(base)).toMatchObject({
      lowSample: false,
      rows: [
        { key: "under15m", count: 6, pct: 60 },
        { key: "from15to60m", count: 3, pct: 30 },
        { key: "over60m", count: 1, pct: 10 },
      ],
    });
  });
  it("küçük örnek uyarısı eşiğin altında", () => {
    expect(LOW_SAMPLE).toBe(5);
    expect(firstResponseRows({ ...base, total: 4 }).lowSample).toBe(true);
    expect(firstResponseRows({ ...base, total: 0 }).lowSample).toBe(false);
  });
});
