import { describe, expect, it } from "vitest";

import { accessOf, createChatAccess } from "./chat-access.js";

const A = { id: "a", role: "agent" as const };
const B = { id: "b", role: "agent" as const };
const ADMIN = { id: "y", role: "admin" as const };
const line = (userId: string | null) => ({ ref: "r", session: "s", userId });

describe("accessOf (ADR-021, K43)", () => {
  it("yönetici her sohbette send alır (hattı olmasa da)", () => {
    expect(accessOf(ADMIN, line("a"), "b")).toBe("send");
    expect(accessOf(ADMIN, line(null), null)).toBe("send");
  });

  it("sohbet yoksa kimse erişemez", () => {
    expect(accessOf(ADMIN, null, null)).toBe("none");
    expect(accessOf(A, null, null)).toBe("none");
  });

  it("sahip yoksa hattın danışmanı; başka hattın danışmanı none", () => {
    expect(accessOf(A, line("a"), null)).toBe("send");
    expect(accessOf(B, line("a"), null)).toBe("none");
  });

  it("sahip varsa yalnız sahip: eski hat sahibi anında none", () => {
    expect(accessOf(B, line("a"), "b")).toBe("send");
    expect(accessOf(A, line("a"), "b")).toBe("none");
  });

  it("devredilmiş sohbette yeni sahip başkasının hattında da yazar (send = read)", () => {
    expect(accessOf(B, line("a"), "b")).toBe("send");
  });

  it("hattı olmayan sohbeti yalnız yönetici görür, sahip kaydı olsa da", () => {
    expect(accessOf(A, line(null), null)).toBe("none");
    expect(accessOf(A, line(null), "a")).toBe("none");
  });
});

describe("createChatAccess", () => {
  it("sahibi her istekte yeniden sorar (önbellek yok)", async () => {
    let owner: string | null = null;
    const access = createChatAccess({
      chatLine: async () => line("a"),
      currentOwnerId: async () => owner,
    });
    expect((await access.resolve(A, "c")).access).toBe("send");
    owner = "b";
    expect((await access.resolve(A, "c")).access).toBe("none");
    expect((await access.resolve(B, "c")).access).toBe("send");
  });

  it("yönetici için sahip sorgusu yapılmaz; sohbet yoksa target null", async () => {
    let asked = 0;
    const access = createChatAccess({
      chatLine: async (id) => (id === "var" ? line("a") : null),
      currentOwnerId: async () => (asked++, null),
    });
    expect((await access.resolve(ADMIN, "var")).access).toBe("send");
    expect(asked).toBe(0);
    expect(await access.resolve(A, "yok")).toEqual({ access: "none", target: null });
  });
});
