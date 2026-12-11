import { describe, expect, it } from "vitest";

import type { UserActivityView } from "../../../sandbox/src/activity-types.js";
import type { ChatView, LineView } from "../../../sandbox/src/api-types.js";
import { SHARED_LINE, filterRadar, radarRows, radarSummary } from "./radar";

const NOW = Date.parse("2026-01-01T12:00:00Z");
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();

const line = (id: string, userId: string | null, status = "WORKING"): LineView => ({
  id,
  name: id,
  userId,
  status,
});
const chat = (lineId: string, waitingSince: string | null) =>
  ({ lineId, waitingSince }) as Pick<ChatView, "lineId" | "waitingSince">;
const user = (id: string, lineId: string | null, over: Partial<UserActivityView> = {}) =>
  ({
    id,
    name: `Kişi ${id}`,
    suspended: false,
    lineId,
    avgFirstResponseSec: 300,
    ...over,
  }) as UserActivityView;

describe("radar", () => {
  it("kullanıcısız hat 'Ortak hat'tır; ilk yanıt ortalaması yoktur", () => {
    const [row] = radarRows([line("Ortak", null)], [], [user("u1", "baska")], NOW);
    expect(row).toMatchObject({
      owner: { kind: "shared" },
      ownerName: SHARED_LINE,
      avgFirstResponseSec: null,
    });
  });

  it("hat sahibi etkinlik satırından lineId ile gelir; ilk yanıt kullanıcı bazlıdır", () => {
    const [row] = radarRows([line("A", "u1")], [], [user("u1", "A")], NOW);
    expect(row).toMatchObject({
      owner: { kind: "user", name: "Kişi u1", suspended: false },
      ownerName: "Kişi u1",
      avgFirstResponseSec: 300,
    });
  });

  it("kullanıcısı askıda hat askıda işaretlenir", () => {
    const [row] = radarRows([line("A", "u1")], [], [user("u1", "A", { suspended: true })], NOW);
    expect(row!.owner).toEqual({ kind: "user", name: "Kişi u1", suspended: true });
  });

  it("etkinlik alınamadıysa tablo yine çizilir, sahip bilinmez ve ilk yanıt '—' (null)", () => {
    const rows = radarRows([line("A", "u1"), line("B", null)], [chat("A", ago(5))], null, NOW);
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.id === "A")).toMatchObject({
      owner: { kind: "unknown" },
      ownerName: "",
      waiting: 1,
      avgFirstResponseSec: null,
    });
    expect(rows.find((r) => r.id === "B")!.owner).toEqual({ kind: "shared" });
  });

  it("bekleyen, ≥15 dk, ≥60 dk ve en uzun beklemeyi sayar (K38 eşikleri)", () => {
    const chats = [
      chat("A", ago(5)),
      chat("A", ago(15)),
      chat("A", ago(60)),
      chat("A", ago(200)),
      chat("A", null),
      chat("B", ago(1)),
    ];
    const rows = radarRows([line("A", null), line("B", null)], chats, [], NOW);
    expect(rows.find((r) => r.id === "A")).toMatchObject({
      waiting: 4,
      late: 3,
      overdue: 2,
      since: ago(200),
    });
  });

  it("hiç bekleyen yoksa sayılar sıfır, en uzun bekleme yok", () => {
    const [row] = radarRows([line("A", null)], [chat("A", null)], [], NOW);
    expect(row).toMatchObject({ waiting: 0, late: 0, overdue: 0, since: null });
    expect(radarSummary([row!])).toEqual({ online: 1, total: 1, waiting: 0, late: 0, overdue: 0 });
  });

  it("sıralama: bağlı olmayan önde, sonra ≥60 dk, sonra ≥15 dk, sonra ad", () => {
    const lines = [
      line("Çiçek", null),
      line("Ada", null),
      line("Geç", null),
      line("Kritik", null),
      line("Kopuk", null, "FAILED"),
      line("QR", null, "SCAN_QR_CODE"),
    ];
    const chats = [chat("Kritik", ago(90)), chat("Geç", ago(20)), chat("Geç", ago(30))];
    expect(radarRows(lines, chats, [], NOW).map((r) => r.id)).toEqual([
      "Kopuk",
      "QR",
      "Kritik",
      "Geç",
      "Ada",
      "Çiçek",
    ]);
  });

  it("özet: bağlı hat x/y ve bekleme uyarısı", () => {
    const rows = radarRows(
      [line("A", null), line("B", null, "STOPPED")],
      [chat("A", ago(70)), chat("B", ago(20)), chat("B", ago(2))],
      [],
      NOW,
    );
    expect(radarSummary(rows)).toEqual({ online: 1, total: 2, waiting: 3, late: 2, overdue: 1 });
  });

  it("arama hat adında ve sahip adında (Ortak hat dahil) Türkçe küçük harfle çalışır", () => {
    const rows = radarRows(
      [line("İzmir", "u1"), line("Ankara", null)],
      [],
      [user("u1", "İzmir", { name: "Işıl" })],
      NOW,
    );
    expect(filterRadar(rows, "izmir").map((r) => r.id)).toEqual(["İzmir"]);
    expect(filterRadar(rows, "ışıl").map((r) => r.id)).toEqual(["İzmir"]);
    expect(filterRadar(rows, "ortak").map((r) => r.id)).toEqual(["Ankara"]);
    expect(filterRadar(rows, " ")).toHaveLength(2);
  });
});
