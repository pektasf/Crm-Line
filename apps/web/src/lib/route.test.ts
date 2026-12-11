import { describe, expect, it } from "vitest";

import { inboxHash, parseHash, viewHash } from "./route";

describe("yönlendirme", () => {
  it("görünümü ve sohbet kimliğini okur", () => {
    expect(parseHash("")).toEqual({ view: "inbox", chatId: null });
    expect(parseHash("#/inbox/abc/")).toEqual({ view: "inbox", chatId: "abc" });
    for (const view of ["follow", "lines", "users", "reports"] as const) {
      expect(parseHash(viewHash(view))).toEqual({ view, chatId: null });
    }
    expect(parseHash("#/bilinmeyen")).toEqual({ view: "inbox", chatId: null });
  });

  it("sohbet seçimini kodlar", () => {
    expect(inboxHash("a b")).toBe("#/inbox/a%20b");
    expect(inboxHash(null)).toBe("#/inbox");
  });
});
