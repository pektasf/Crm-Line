import { describe, expect, it } from "vitest";

import type { AuthStore, User } from "./auth-store.js";
import { createAuth, hashPassword, verifyPassword } from "./auth.js";

const user: User = { id: "u", email: "a@example.invalid", name: "Sahte", role: "agent" };

function setup() {
  let time = 0;
  let stored: string | null = null;
  const sessions = new Set<string>();
  const store: AuthStore = {
    hasCredentials: async () => stored !== null,
    createUser: async (u) => ((stored = u.passwordHash), "u"),
    credentials: async (email) =>
      stored && email === user.email ? { userId: "u", passwordHash: stored } : null,
    createSession: async (hash) => void sessions.add(hash),
    sessionUser: async (hash) => (sessions.has(hash) ? user : null),
    revokeSession: async (hash) => void sessions.delete(hash),
    listUsers: async () => [user],
    disableUser: async () => true,
    audit: async () => {},
  };
  return {
    auth: createAuth(store, () => time),
    sessions,
    advance: (ms: number) => (time += ms),
  };
}
const first = { email: " A@Example.invalid ", name: "Sahte", password: "sahte-parola" };

describe("giriş", () => {
  it("parolayı düz saklamaz", async () => {
    const hash = await hashPassword("sahte-parola");
    expect(hash).not.toContain("sahte");
    expect(await verifyPassword("sahte-parola", hash)).toBe(true);
    expect(await verifyPassword("yanlis", hash)).toBe(false);
  });

  it("ilk yönetici yalnız bir kez kurulur; kısa parola reddedilir", async () => {
    const { auth } = setup();
    expect(await auth.setup({ ...first, password: "kisa" })).toBe("invalid");
    expect(await auth.setup(first)).toBe("created");
    expect(await auth.setup(first)).toBe("exists");
  });

  it("belirteç özetle saklanır; çıkışta geçersiz olur", async () => {
    const { auth, sessions } = setup();
    await auth.setup(first);
    const token = (await auth.login(user.email, first.password))!;
    expect([...sessions]).not.toContain(token);
    expect(await auth.user(token)).toEqual(user);
    await auth.logout(token, user);
    expect(await auth.user(token)).toBeNull();
  });

  it("art arda hatada kilitler, süre dolunca açar", async () => {
    const { auth, advance } = setup();
    await auth.setup(first);
    for (let i = 0; i < 5; i++) expect(await auth.login(user.email, "yanlis-parola")).toBeNull();
    expect(await auth.login(user.email, first.password)).toBeNull();
    advance(15 * 60_000 + 1);
    expect(await auth.login(user.email, first.password)).toBeTruthy();
  });
});
