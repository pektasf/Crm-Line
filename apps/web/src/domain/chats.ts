import type { Chat, ChatFilter, Message } from "./types";

export const FILTER_LABELS: ReadonlyArray<{ id: ChatFilter; label: string }> = [
  { id: "all", label: "Tümü" },
  { id: "unread", label: "Okunmamış" },
  { id: "assigned", label: "Bana atanan" },
  { id: "groups", label: "Gruplar" },
  { id: "favourite", label: "Favoriler" },
  { id: "closed", label: "Kapatılan" },
  { id: "spam", label: "Spam" },
];

function matchesFilter(chat: Chat, filter: ChatFilter): boolean {
  switch (filter) {
    case "all":
      return chat.status === "open" && !chat.spam;
    case "unread":
      return chat.status === "open" && !chat.spam && chat.unread > 0;
    case "assigned":
      return chat.status === "open" && !chat.spam && chat.zoho?.owner === "Siz";
    case "groups":
      return chat.status === "open" && !chat.spam && chat.kind === "group";
    case "favourite":
      return chat.status === "open" && !chat.spam && chat.favourite;
    case "closed":
      return chat.status === "closed";
    case "spam":
      return chat.spam;
  }
}

function lastMessageOf(chat: Chat): Message | undefined {
  return chat.messages[chat.messages.length - 1];
}

/** Ad, maskeli kimlik ve son mesaj metninde arama. */
export function matchesQuery(chat: Chat, rawQuery: string): boolean {
  const query = rawQuery.trim().toLocaleLowerCase("tr-TR");
  if (query.length === 0) return true;
  const last = lastMessageOf(chat);
  const haystack = [
    chat.name,
    chat.address,
    chat.kind === "group" ? "grup" : "",
    chat.tags.join(" "),
    last && last.body.type === "text" ? last.body.text : "",
  ]
    .join(" ")
    .toLocaleLowerCase("tr-TR");
  return haystack.includes(query);
}

export function filterChats(chats: readonly Chat[], filter: ChatFilter, query = ""): Chat[] {
  return chats.filter((chat) => matchesFilter(chat, filter) && matchesQuery(chat, query));
}

export function filterCounts(chats: readonly Chat[]): Record<ChatFilter, number> {
  const counts: Record<ChatFilter, number> = {
    all: 0,
    unread: 0,
    assigned: 0,
    groups: 0,
    favourite: 0,
    closed: 0,
    spam: 0,
  };
  for (const chat of chats) {
    for (const { id } of FILTER_LABELS) {
      if (matchesFilter(chat, id)) counts[id] += 1;
    }
  }
  return counts;
}

/** Okunmadı sayacını sıfırlar; seçim yan etki yaratmasın diye yeni nesne döner. */
export function markRead(chat: Chat): Chat {
  return chat.unread === 0 ? chat : { ...chat, unread: 0 };
}

export function unreadTotal(chats: readonly Chat[]): number {
  return chats.reduce((total, chat) => total + (chat.spam ? 0 : chat.unread), 0);
}
