import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { LOCK_MS, MAX_FAILURES } from "../../../sandbox/src/auth.js";
import { SEND_RESULTS } from "../../../sandbox/src/sender.js";
import {
  GUIDE_SECTIONS,
  guideAnchor,
  LEAD_CREATE_PER_HOUR,
  LOGIN_LOCK,
  SEND_PROBLEMS,
} from "./guide";

describe("kullanım kılavuzu", () => {
  it("bölüm kimlikleri benzersiz ve istenen konuları kapsar", () => {
    const ids = GUIDE_SECTIONS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ["hatlar", "gelen", "not", "zoho", "takip", "kisayollar", "sss"]) {
      expect(ids).toContain(id);
    }
    expect(guideAnchor("hatlar")).toBe("kilavuz-hatlar");
  });

  it("giriş kilidi sayıları sunucu sabitiyle aynı", () => {
    expect(LOGIN_LOCK.failures).toBe(MAX_FAILURES);
    expect(LOGIN_LOCK.minutes * 60_000).toBe(LOCK_MS);
  });

  it("Lead açma saatlik sınırı lead-sync.ts ile aynı", () => {
    const src = readFileSync(join(__dirname, "../../../sandbox/src/lead-sync.ts"), "utf8");
    expect(src).toContain(`const HOURLY_CREATE_LIMIT = ${LEAD_CREATE_PER_HOUR};`);
  });

  it("mesaj gitmiyor yanıtları gönderim kapısının metinleridir (Gönderildi hariç)", () => {
    expect(SEND_PROBLEMS.map((p) => p.code)).not.toContain("sent");
    expect(SEND_PROBLEMS).toHaveLength(Object.keys(SEND_RESULTS).length - 1);
    for (const p of SEND_PROBLEMS) expect(p.text).toBe(SEND_RESULTS[p.code]);
  });
});
