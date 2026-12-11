import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  bucketOfSeconds,
  buildFirstResponse,
  buildVolume,
  parseDays,
  type FirstResponseRow,
} from "./reports.js";
import { CRITICAL_MINUTES, WARN_MINUTES } from "./wait-levels.js";

describe("rapor saf birleştirme (ADR-020)", () => {
  it("days yalnız 7 veya 30; öteki 400 için null", () => {
    expect(parseDays("7")).toBe(7);
    expect(parseDays("30")).toBe(30);
    for (const v of ["1", "abc", "", "7.5", "07", "30 ", undefined, ["7", "30"]]) {
      expect(parseDays(v)).toBeNull();
    }
  });

  it("kova sınırları wait-levels sabitlerinden: tam 15 dk ve tam 60 dk üst kovaya düşer", () => {
    expect(bucketOfSeconds(WARN_MINUTES * 60 - 1)).toBe("under15m");
    expect(bucketOfSeconds(WARN_MINUTES * 60)).toBe("from15to60m");
    expect(bucketOfSeconds(CRITICAL_MINUTES * 60 - 1)).toBe("from15to60m");
    expect(bucketOfSeconds(CRITICAL_MINUTES * 60)).toBe("over60m");
    expect(bucketOfSeconds(0)).toBe("under15m");
  });

  it("hacim: sıfırlı günler korunur, since ISO gün olarak döner", () => {
    const v = buildVolume(
      [
        { date: "2026-01-01", received: 0, sent: 0 },
        { date: "2026-01-02", received: 3, sent: 1 },
      ],
      "2026-01-02",
    );
    expect(v.days).toHaveLength(2);
    expect(v.days[0]).toEqual({ date: "2026-01-01", received: 0, sent: 0 });
    expect(v.since).toBe("2026-01-02");
    expect(buildVolume([], null).since).toBeNull();
  });

  it("ilk yanıt: dağılım toplamı total; medyan tek/çift sayıda yuvarlanır; boşta null", () => {
    const row = (u: number, m: number, o: number, med: number | null): FirstResponseRow => ({
      under15m: u,
      from15to60m: m,
      over60m: o,
      medianSec: med,
    });
    expect(buildFirstResponse(row(2, 1, 1, 301.6))).toEqual({
      windowDays: 7,
      buckets: { under15m: 2, from15to60m: 1, over60m: 1 },
      total: 4,
      medianSec: 302,
    });
    expect(buildFirstResponse(row(0, 0, 0, null))).toMatchObject({ total: 0, medianSec: null });
  });

  it("gizlilik: sorgular mesaj metni sütununu seçmez, yanıt anahtarları beyaz listede", () => {
    const src = readFileSync(new URL("./reports.ts", import.meta.url), "utf8");
    const sqlSrc = readFileSync(new URL("./first-response-sql.ts", import.meta.url), "utf8");
    for (const text of [src, sqlSrc]) {
      expect(text).not.toMatch(/\bm\.(body|text|content)\b|\bbody\b\s*(,|FROM)/i);
      expect(text).not.toMatch(/phone|chat_id\s+AS|external_ref/i);
    }
    const keys = Object.keys(
      buildFirstResponse({ under15m: 0, from15to60m: 0, over60m: 0, medianSec: null }),
    );
    expect(keys.sort()).toEqual(["buckets", "medianSec", "total", "windowDays"]);
  });
});
