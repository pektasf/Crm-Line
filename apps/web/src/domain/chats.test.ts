import { describe, expect, it } from "vitest";

import { filterChats, filterCounts, markRead, matchesQuery, unreadTotal } from "./chats";
import type { Chat, Message } from "./types";

function message(id: string, text: string): Message {
  return { id, direction: "in", at: "10:00", day: "today", body: { type: "text", text } };
}

function chat(overrides: Partial<Chat> & Pick<Chat, "id" | "name">): Chat {
  return {
    address: "000@lid",
    kind: "direct",
    status: "open",
    spam: false,
    favourite: false,
    unread: 0,
    lastActivity: "10:00",
    zoho: null,
    tags: [],
    messages: [message(`${overrides.id}-1`, "merhaba")],
    ...overrides,
  };
}

const chats: Chat[] = [
  chat({
    id: "ayse",
    name: "Ayşe Yıldız",
    unread: 2,
    favourite: true,
    zoho: { type: "lead", id: "ZOHO-1", owner: "Siz" },
  }),
  chat({
    id: "ekip",
    name: "Diş Ekibi",
    kind: "group",
    unread: 1,
    address: "120@g.us",
  }),
  chat({
    id: "ali",
    name: "Ali Vural",
    zoho: { type: "contact", id: "ZOHO-2", owner: "Dr. Elif" },
    messages: [message("ali-1", "İmplant fiyatı nedir?")],
  }),
  chat({ id: "kapali", name: "Kapatılan sohbet", status: "closed" }),
  chat({ id: "spam", name: "Kampanya", spam: true }),
];

describe("filterChats", () => {
  it("Tümü filtresi kapalı ve spam sohbetleri göstermez", () => {
    const ids = filterChats(chats, "all").map((item) => item.id);
    expect(ids).toEqual(["ayse", "ekip", "ali"]);
  });

  it("okunmamış ve atanan filtreleri doğru daraltır", () => {
    expect(filterChats(chats, "unread").map((item) => item.id)).toEqual(["ayse", "ekip"]);
    expect(filterChats(chats, "assigned").map((item) => item.id)).toEqual(["ayse"]);
  });

  it("grup, favori, kapalı ve spam filtreleri birbirine karışmaz", () => {
    expect(filterChats(chats, "groups").map((item) => item.id)).toEqual(["ekip"]);
    expect(filterChats(chats, "favourite").map((item) => item.id)).toEqual(["ayse"]);
    expect(filterChats(chats, "closed").map((item) => item.id)).toEqual(["kapali"]);
    expect(filterChats(chats, "spam").map((item) => item.id)).toEqual(["spam"]);
  });

  it("arama ad, kimlik ve son mesaj metninde çalışır", () => {
    expect(filterChats(chats, "all", "ayşe")).toHaveLength(1);
    expect(filterChats(chats, "all", "120@g.us")).toHaveLength(1);
    expect(filterChats(chats, "all", "implant")).toHaveLength(1);
    expect(filterChats(chats, "all", "  ")).toHaveLength(3);
  });

  it("boş sorgu tüm sonuçları döner", () => {
    expect(matchesQuery(chats[0]!, "")).toBe(true);
  });
});

describe("filterCounts ve unreadTotal", () => {
  it("her filtre için sayı üretir", () => {
    const counts = filterCounts(chats);
    expect(counts.unread).toBe(2);
    expect(counts.groups).toBe(1);
    expect(counts.spam).toBe(1);
  });

  it("spam okunmadı sayılmaz", () => {
    const withSpamUnread = [...chats, chat({ id: "x", name: "X", spam: true, unread: 9 })];
    expect(unreadTotal(withSpamUnread)).toBe(3);
  });
});

describe("markRead", () => {
  it("okunmadı sayacını sıfırlar ve yeni nesne döner", () => {
    const read = markRead(chats[0]!);
    expect(read.unread).toBe(0);
    expect(read).not.toBe(chats[0]);
  });

  it("zaten okunmuş sohbette gereksiz kopya üretmez", () => {
    const source = chats[2]!;
    expect(markRead(source)).toBe(source);
  });
});
