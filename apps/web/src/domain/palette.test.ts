import { describe, expect, it } from "vitest";

import type { ChatView, LineView, User } from "../../../sandbox/src/api-types.js";
import {
  ALL_LINES_ACTION,
  foldTr,
  groupPalette,
  paletteItems,
  paletteStep,
  RECENT_CHATS,
  searchPalette,
  type PaletteSource,
} from "./palette";

// Açıkça uydurma adlar (kural 1): gerçek kişi/numara yok.
const chat = (id: string, name: string, lastAt: string, lineId = "l1"): ChatView => ({
  id,
  lineId,
  ref: `uydurma-${id}@c.us`,
  name,
  lastAt,
  count: 1,
  unread: 0,
  preview: null,
  lastDirection: "in",
  waitingSince: null,
  lead: null,
  owner: "Uydurma Danışman",
  leadUrl: null,
  zohoError: null,
  tagIds: [],
});
const lines: LineView[] = [
  { id: "l1", name: "Uydurma Hat A", userId: null, status: "WORKING" },
  { id: "l2", name: "Uydurma Hat B", userId: null, status: "STOPPED" },
];
const users: User[] = [
  { id: "u1", email: "uydurma1@example.invalid", name: "Işıl Uydurma", role: "agent" },
  { id: "u2", email: "uydurma2@example.invalid", name: "İlker Uydurma", role: "admin" },
];
const src = (over: Partial<PaletteSource> = {}): PaletteSource => ({
  chats: [
    chat("c1", "Uydurma Kişi Şükrü", "2026-12-10T10:00:00Z"),
    chat("c2", "Uydurma Kişi Çağla", "2026-12-11T10:00:00Z", "l2"),
  ],
  lines,
  users,
  pages: [
    { view: "inbox", label: "Gelen kutusu" },
    { view: "users", label: "Kullanıcılar" },
  ],
  actions: [{ id: "help", label: "Kısayol yardımı", hint: "?" }],
  ...over,
});

describe("foldTr", () => {
  it("İ/ı ve Türkçe harfleri katlar", () => {
    expect(foldTr("İstanbul")).toBe("istanbul");
    expect(foldTr("KULLANICI")).toBe("kullanici");
    expect(foldTr("Işıl")).toBe("isil");
    expect(foldTr("  Şükrü   Çağla ÖĞ ")).toBe("sukru cagla og");
  });
});

describe("paletteItems", () => {
  it("sayfa, eylem, sohbet (en yeni önce), hat ve kullanıcı öğeleri üretir", () => {
    const items = paletteItems(src());
    expect(items.map((i) => i.id)).toEqual([
      "page-inbox",
      "page-users",
      "action-help",
      "chat-c2",
      "chat-c1",
      "line-l1",
      "line-l2",
      "user-u1",
      "user-u2",
    ]);
    expect(items.find((i) => i.id === "chat-c2")).toMatchObject({
      hint: "Uydurma Hat B · Sahip: Uydurma Danışman",
      target: { type: "hash", hash: "#/inbox/c2" },
    });
    expect(items.find((i) => i.id === "user-u2")?.target).toEqual({
      type: "hash",
      hash: "#/users",
    });
  });

  it("kullanıcı listesi yoksa kullanıcı öğesi yok", () => {
    expect(paletteItems(src({ users: null })).some((i) => i.kind === "user")).toBe(false);
  });

  it("hat süzgeci yokken (danışman) hat öğesi hat sayfasına gider, 'Tüm hatlar' yok", () => {
    const items = paletteItems(src());
    expect(items.find((i) => i.id === "line-l1")?.target).toEqual({
      type: "hash",
      hash: "#/lines",
    });
    expect(items.some((i) => i.id === ALL_LINES_ACTION.id)).toBe(false);
  });

  it("yöneticide hat öğesi gelen kutusunu o hatta süzer; 'Tüm hatlar' süzgeci kaldırır", () => {
    const items = paletteItems(src({ lineFilter: true }));
    expect(items.find((i) => i.id === "line-l2")?.target).toEqual({ type: "line", id: "l2" });
    const all = items.find((i) => i.id === "action-all-lines");
    expect(all).toMatchObject({ kind: "action", label: "Tüm hatlar" });
    expect(all?.target).toEqual({ type: "line", id: "" });
    // Eylemler grubunda, sabit eylemlerden sonra.
    expect(items.map((i) => i.id).slice(2, 4)).toEqual(["action-help", "action-all-lines"]);
  });

  it("hat yoksa 'Tüm hatlar' eylemi çıkmaz", () => {
    const items = paletteItems(src({ lineFilter: true, lines: [] }));
    expect(items.some((i) => i.id === "action-all-lines")).toBe(false);
  });

  it("'Tüm hatlar' boş aramada eylemlerle görünür, 'hat' aramasında bulunur", () => {
    const items = paletteItems(src({ lineFilter: true }));
    expect(searchPalette(items, "").some((r) => r.id === "action-all-lines")).toBe(true);
    expect(searchPalette(items, "tum hat").map((r) => r.id)).toEqual(["action-all-lines"]);
  });
});

describe("searchPalette", () => {
  const items = paletteItems(src());

  it("boş aramada sayfalar, eylemler ve en son sohbetler", () => {
    const many = paletteItems(
      src({
        chats: Array.from({ length: 9 }, (_, i) =>
          chat(`x${i}`, `Uydurma ${i}`, `2026-12-0${i + 1}`),
        ),
      }),
    );
    const res = searchPalette(many, "  ");
    expect(res.filter((r) => r.kind === "chat")).toHaveLength(RECENT_CHATS);
    expect(res.some((r) => r.kind === "line" || r.kind === "user")).toBe(false);
  });

  it("Türkçe harflerden bağımsız bulur", () => {
    expect(searchPalette(items, "sukru").map((r) => r.id)).toEqual(["chat-c1"]);
    expect(searchPalette(items, "ÇAĞLA").map((r) => r.id)).toEqual(["chat-c2"]);
    expect(searchPalette(items, "isil").map((r) => r.id)).toEqual(["user-u1"]);
    expect(searchPalette(items, "ilker").map((r) => r.id)).toEqual(["user-u2"]);
    expect(searchPalette(items, "kullanici").map((r) => r.id)).toEqual(["page-users"]);
  });

  it("ipucunda (hat adı) da arar; sonuç grup sırasında", () => {
    const res = searchPalette(items, "hat b");
    expect(res.map((r) => r.id)).toEqual(["chat-c2", "line-l2"]);
  });

  it("eşleşme yoksa boş", () => {
    expect(searchPalette(items, "zzz")).toEqual([]);
  });
});

describe("groupPalette", () => {
  it("boş grupları atar", () => {
    const groups = groupPalette(searchPalette(paletteItems(src()), "uydurma hat"));
    expect(groups.map((g) => g.title)).toEqual(["Sohbetler", "Hatlar"]);
  });
});

describe("paletteStep", () => {
  it("dolanarak gezer", () => {
    expect(paletteStep(-1, 3, "ArrowDown")).toBe(0);
    expect(paletteStep(2, 3, "ArrowDown")).toBe(0);
    expect(paletteStep(0, 3, "ArrowUp")).toBe(2);
    expect(paletteStep(1, 3, "Home")).toBe(0);
    expect(paletteStep(0, 3, "End")).toBe(2);
    expect(paletteStep(0, 0, "ArrowDown")).toBe(-1);
  });
});
