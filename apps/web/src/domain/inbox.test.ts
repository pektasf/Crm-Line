import { describe, expect, it } from "vitest";

import type { ChatView, LineView } from "../../../sandbox/src/api-types.js";
import { chatTitle, filterChats, lineTone, NO_OWNER, ownersOf, tabCounts } from "./inbox";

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
  it("sekme, hat ve aramayı birlikte uygular", () => {
    const all = { query: "", lineId: "", tab: "all" } as const;
    expect(ids(filterChats(chats, { ...all, tab: "waiting" }))).toEqual(["1"]);
    expect(ids(filterChats(chats, { ...all, tab: "unlinked" }))).toEqual(["2"]);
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
    expect(tabCounts(chats, "a")).toEqual({ all: 2, waiting: 1, unread: 1, unlinked: 1 });
  });

  it("adı olmayan sohbeti kimlikle adlandırır ve hat rengini sıradan seçer", () => {
    expect(chatTitle(chat("9"))).toBe("9");
    const lines = ["a", "b"].map((id) => ({ id }) as LineView);
    expect(lineTone(lines, "b")).toBe(1);
    expect(lineTone(lines, "yok")).toBe(0);
  });
});
