import { describe, expect, it } from "vitest";

import { inboxHash, parseHash, viewHash } from "./route";

describe("parseHash", () => {
  it("boş ve kök hash'leri gelen kutusuna çevirir", () => {
    expect(parseHash("")).toEqual({ view: "inbox", chatId: null });
    expect(parseHash("#/")).toEqual({ view: "inbox", chatId: null });
    expect(parseHash("#/inbox")).toEqual({ view: "inbox", chatId: null });
  });

  it("sohbet kimliğini taşır", () => {
    expect(parseHash("#/inbox/ayse")).toEqual({ view: "inbox", chatId: "ayse" });
    expect(parseHash("#/inbox/ayse/")).toEqual({ view: "inbox", chatId: "ayse" });
  });

  it("diğer görünümleri tanır", () => {
    expect(parseHash("#/lines")).toEqual({ view: "lines" });
    expect(parseHash("#/connect")).toEqual({ view: "connect" });
    expect(parseHash("#/design")).toEqual({ view: "design" });
  });

  it("bilinmeyen yolu gelen kutusuna düşürür", () => {
    expect(parseHash("#/bilinmeyen")).toEqual({ view: "inbox", chatId: null });
  });
});

describe("hash üreticileri", () => {
  it("sohbet seçimini kodlar", () => {
    expect(inboxHash("ayse")).toBe("#/inbox/ayse");
    expect(inboxHash(null)).toBe("#/inbox");
    expect(inboxHash("a b")).toBe("#/inbox/a%20b");
  });

  it("görünüm hash'i üretir", () => {
    expect(viewHash("connect")).toBe("#/connect");
  });
});
