import { describe, expect, it } from "vitest";

import type { ChatView, LineView } from "../../../sandbox/src/api-types.js";
import {
  activeFilterCount,
  chatTitle,
  emptyCopy,
  filterChats,
  inWaitAlert,
  isMine,
  lineTone,
  NO_OWNER,
  ownersOf,
  pillCounts,
  pillFilters,
  rowLabel,
  tabCounts,
} from "./inbox";

const chat = (id: string, extra: Partial<ChatView> = {}) =>
  ({
    id,
    lineId: "a",
    ref: `${id}@lid`,
    name: null,
    lead: "Sahte Lead",
    preview: null,
    unread: 0,
    waitingSince: null,
    ...extra,
  }) as ChatView;

const chats = [
  chat("1", { name: "İpek Sahte", waitingSince: "2026-01-01T00:00:00Z", unread: 2 }),
  chat("2", { lead: null }),
  chat("3", { lineId: "b", preview: "randevu" }),
];
const ids = (list: ChatView[]) => list.map((c) => c.id);

describe("gelen kutusu", () => {
  it("durum, hat ve aramayı birlikte uygular", () => {
    const all = { query: "", lineId: "", tab: "all" } as const;
    expect(ids(filterChats(chats, { ...all, status: "waiting" }))).toEqual(["1"]);
    expect(ids(filterChats(chats, { ...all, status: "unlinked" }))).toEqual(["2"]);
    expect(ids(filterChats(chats, { ...all, tab: "unread" }))).toEqual(["1"]);
    expect(ids(filterChats(chats, { ...all, lineId: "b" }))).toEqual(["3"]);
    expect(ids(filterChats(chats, { ...all, query: "ipek" }))).toEqual(["1"]);
    expect(ids(filterChats(chats, { ...all, query: "RANDEVU" }))).toEqual(["3"]);
  });

  it("etikete göre süzer", () => {
    const tagged = [chat("1", { tagIds: ["t"] }), chat("2", { tagIds: [] })];
    const all = { query: "", lineId: "", tab: "all" } as const;
    expect(ids(filterChats(tagged, { ...all, tagId: "t" }))).toEqual(["1"]);
    expect(ids(filterChats(tagged, all))).toEqual(["1", "2"]);
  });

  it("Zoho sahibine göre süzer; sahibi olmayanı ayrı seçer", () => {
    const owned = [
      chat("1", { owner: "Sahte Ali" }),
      chat("2", { owner: null }),
      chat("3", { owner: "Sahte Ayşe" }),
    ];
    const all = { query: "", lineId: "", tab: "all" } as const;
    expect(ids(filterChats(owned, { ...all, owner: "Sahte Ali" }))).toEqual(["1"]);
    expect(ids(filterChats(owned, { ...all, owner: NO_OWNER }))).toEqual(["2"]);
    expect(ids(filterChats(owned, all))).toEqual(["1", "2", "3"]);
    expect(ownersOf(owned)).toEqual(["Sahte Ali", "Sahte Ayşe"]);
  });

  it("sayaçları seçili hatta göre verir", () => {
    expect(tabCounts(chats, "a")).toEqual({ all: 2, mine: 0, unassigned: 2, unread: 1 });
  });

  it("Bana atanan ve Atanmamış sekmeleri Zoho sahibinden türer", () => {
    const owned = [
      chat("1", { owner: "Sahte  Ayşe " }),
      chat("2", { owner: null }),
      chat("3", { owner: "Sahte Ali" }),
    ];
    const all = { query: "", lineId: "", me: "sahte ayşe" } as const;
    expect(ids(filterChats(owned, { ...all, tab: "mine" }))).toEqual(["1"]);
    expect(ids(filterChats(owned, { ...all, tab: "unassigned" }))).toEqual(["2"]);
    expect(tabCounts(owned, "", "Sahte Ayşe")).toEqual({
      all: 3,
      mine: 1,
      unassigned: 1,
      unread: 0,
    });
    // Ad boşsa hiçbir sohbet "bana atanan" sayılmaz.
    expect(isMine(owned[0]!, " ")).toBe(false);
    expect(isMine(chat("4", { owner: null }), "Sahte Ali")).toBe(false);
  });

  it("boş listenin nedenini ve sonraki adımını verir", () => {
    const f = { query: "", lineId: "", tab: "all" } as const;
    expect(emptyCopy(0, f).action).toBe("lines");
    expect(emptyCopy(5, { ...f, query: "randevu" }).title).toBe("“randevu” için sonuç yok");
    expect(emptyCopy(5, { ...f, tab: "mine" }).title).toBe("Size atanmış sohbet yok");
    expect(emptyCopy(5, { ...f, tab: "unread", tagId: "t" })).toMatchObject({
      action: "clear",
      description: "2 süzgeç etkin. Temizleyerek tüm sohbetleri görün.",
    });
    expect(activeFilterCount({ ...f, lineId: "a", owner: NO_OWNER, status: "waiting" })).toBe(3);
  });

  it("satır adını dikkat gerektiren durum önde olacak biçimde kurar", () => {
    expect(
      rowLabel({
        title: "Sahte Kişi",
        unread: 2,
        wait: "1 sa",
        lineName: "Deneme hattı",
        time: "10:05",
        preview: "Merhaba",
        tags: ["Randevu"],
        zohoError: false,
      }),
    ).toBe(
      "Sahte Kişi, 2 okunmamış, 1 sa yanıt bekliyor, hat Deneme hattı, 10:05, etiket: Randevu, Merhaba",
    );
    const long = rowLabel({
      title: "S",
      unread: 0,
      wait: null,
      lineName: "H",
      time: "1",
      preview: "x".repeat(200),
      tags: [],
      zohoError: true,
    });
    expect(long).toBe(`S, Zoho hatası, hat H, 1, ${"x".repeat(119)}…`);
  });

  it("adı olmayan sohbeti kimlikle adlandırır ve hat rengini sıradan seçer", () => {
    expect(chatTitle(chat("9", { ref: "905321112233@c.us" }))).toBe("905321112233");
    // Gizli kimlik (@lid) numara değildir: numara gibi görünmez.
    expect(chatTitle(chat("48786667749553"))).toBe("Adsız kişi …9553");
    expect(chatTitle(chat("48786667749553", { name: "Ayşe" }))).toBe("Ayşe");
    const lines = ["a", "b"].map((id) => ({ id }) as LineView);
    expect(lineTone(lines, "b")).toBe(1);
    expect(lineTone(lines, "yok")).toBe(0);
  });

  describe("bekleme uyarısı hapı (S3, K38: 15 dk)", () => {
    const now = Date.parse("2026-01-01T12:00:00Z");
    const ago = (min: number) => new Date(now - min * 60_000).toISOString();

    it("sınır: 14 dk hayır, 15 dk evet, bekleme yoksa hayır", () => {
      expect(inWaitAlert({ waitingSince: ago(14) }, now)).toBe(false);
      expect(inWaitAlert({ waitingSince: ago(15) }, now)).toBe(true);
      expect(inWaitAlert({ waitingSince: ago(90) }, now)).toBe(true);
      expect(inWaitAlert({ waitingSince: null }, now)).toBe(false);
    });

    const list = [
      chat("1", { waitingSince: ago(14) }),
      chat("2", { waitingSince: ago(15), unread: 1 }),
      chat("3", { waitingSince: null, unread: 3 }),
      chat("4", { lineId: "b", waitingSince: ago(60) }),
    ];

    it("hap süzgeci yalnız ≥15 dk bekleyenleri; durum süzgeci tüm bekleyenleri verir", () => {
      const all = { query: "", lineId: "", now } as const;
      expect(ids(filterChats(list, { ...all, ...pillFilters("alert") }))).toEqual(["2", "4"]);
      expect(ids(filterChats(list, { ...all, tab: "all", status: "waiting" }))).toEqual([
        "1",
        "2",
        "4",
      ]);
      expect(ids(filterChats(list, { ...all, ...pillFilters("unread") }))).toEqual(["2", "3"]);
      expect(ids(filterChats(list, { ...all, ...pillFilters("all") }))).toEqual([
        "1",
        "2",
        "3",
        "4",
      ]);
    });

    it("hap sayaçları seçili hatta göre", () => {
      expect(pillCounts(list, "", now)).toEqual({ all: 4, unread: 2, alert: 2 });
      expect(pillCounts(list, "a", now)).toEqual({ all: 3, unread: 2, alert: 1 });
    });

    it("boş liste metni bekleme uyarısını adlandırır", () => {
      const f = { query: "", lineId: "", tab: "all", alert: true } as const;
      expect(emptyCopy(5, f).title).toBe("Bekleme uyarısı yok");
      expect(emptyCopy(5, { ...f, tagId: "t" }).description).toBe(
        "2 süzgeç etkin. Temizleyerek tüm sohbetleri görün.",
      );
    });
  });

  describe("atama süzgeci penceresinde (Bana atanan / Atanmamış)", () => {
    const owned = [
      chat("1", { owner: "Sahte Ayşe", unread: 1 }),
      chat("2", { owner: null, unread: 1 }),
      chat("3", { owner: "Sahte Ali" }),
    ];
    const base = { query: "", lineId: "", tab: "all", me: "Sahte Ayşe" } as const;

    it("hapla birlikte uygulanır ve etkin süzgeç sayılır", () => {
      expect(ids(filterChats(owned, { ...base, assign: "mine" }))).toEqual(["1"]);
      expect(ids(filterChats(owned, { ...base, assign: "unassigned" }))).toEqual(["2"]);
      expect(ids(filterChats(owned, { ...base, tab: "unread", assign: "unassigned" }))).toEqual([
        "2",
      ]);
      expect(ids(filterChats(owned, { ...base, assign: "" }))).toEqual(["1", "2", "3"]);
      expect(activeFilterCount({ ...base, assign: "mine" })).toBe(1);
    });

    it("yalnız Bana atanan seçiliyse boş liste metni değişmez", () => {
      expect(emptyCopy(5, { ...base, assign: "mine" }).title).toBe("Size atanmış sohbet yok");
      expect(emptyCopy(5, { ...base, assign: "mine", tab: "unread" }).title).toBe(
        "Bu süzgeçlere uyan sohbet yok",
      );
    });
  });
});
