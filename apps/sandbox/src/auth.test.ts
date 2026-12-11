import { describe, expect, it } from "vitest";

import type { AdminOutcome, AuthStore, User } from "./auth-store.js";
import { createAuth, hashPassword, verifyPassword } from "./auth.js";

const user: User = { id: "u", email: "a@example.invalid", name: "Sahte", role: "agent" };

function setup() {
  let time = 0;
  let stored: string | null = null;
  const sessions = new Set<string>();
  const audits: string[] = [];
  const outcomes = { update: "ok", active: "ok" } as { update: AdminOutcome; active: AdminOutcome };
  const store: AuthStore = {
    hasCredentials: async () => stored !== null,
    createUser: async (u) => ((stored = u.passwordHash), "u"),
    credentials: async (email) =>
      stored && email === user.email ? { userId: "u", passwordHash: stored } : null,
    createSession: async (hash) => void sessions.add(hash),
    sessionUser: async (hash) => (sessions.has(hash) ? user : null),
    revokeSession: async (hash) => void sessions.delete(hash),
    listUsers: async () => [user],
    updateUser: async () => outcomes.update,
    setActive: async () => outcomes.active,
    setPassword: async (_id, hash) => ((stored = hash), sessions.clear(), user.email),
    passwordHash: async () => stored,
    audit: async (entry) => void audits.push(entry.action),
  };
  return {
    auth: createAuth(store, () => time),
    sessions,
    audits,
    outcomes,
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

// Her deneme scrypt hesaplar; çok denemeli testler paralel koşuda 5 sn varsayılanını aşabilir.
describe("giriş hız sınırı: IP + hesap (B9)", { timeout: 60_000 }, () => {
  const ATTACKER = "198.51.100.7"; // belgeleme aralığı (RFC 5737), sahte
  const VICTIM = "203.0.113.9";

  it("başka IP'den gelen hatalar hesabı kilitlemez (hesap kilitleme DoS'u)", async () => {
    const { auth } = setup();
    await auth.setup(first);
    for (let i = 0; i < 5; i++) await auth.login(user.email, "yanlis-parola", ATTACKER);
    // Saldırgan IP'si bu hesap için kilitli; doğru parola bile oradan geçmez.
    expect(await auth.login(user.email, first.password, ATTACKER)).toBeNull();
    // Gerçek kullanıcı kendi IP'sinden girer.
    expect(await auth.login(user.email, first.password, VICTIM)).toBeTruthy();
  });

  it("tek IP'den çok hesaba yayılan deneme (parola püskürtme) IP'yi kilitler", async () => {
    const { auth, advance } = setup();
    await auth.setup(first);
    for (let i = 0; i < 20; i++) {
      await auth.login(`sahte${i}@example.invalid`, "yanlis-parola", ATTACKER);
    }
    expect(await auth.login(user.email, first.password, ATTACKER)).toBeNull();
    expect(await auth.login(user.email, first.password, VICTIM)).toBeTruthy();
    advance(15 * 60_000 + 1);
    expect(await auth.login(user.email, first.password, ATTACKER)).toBeTruthy();
  });

  it("çok IP'den dağıtık deneme hesap üst sınırında (50) kilitlenir", async () => {
    const { auth } = setup();
    await auth.setup(first);
    for (let ip = 0; ip < 10; ip++) {
      for (let i = 0; i < 5; i++) await auth.login(user.email, "yanlis-parola", `192.0.2.${ip}`);
    }
    expect(await auth.login(user.email, first.password, VICTIM)).toBeNull();
  });

  it("başarılı giriş IP sayacını sıfırlamaz (geçerli hesapla sayaç aklanmaz)", async () => {
    const { auth } = setup();
    await auth.setup(first);
    for (let i = 0; i < 19; i++) {
      await auth.login(`sahte${i}@example.invalid`, "yanlis-parola", ATTACKER);
    }
    expect(await auth.login(user.email, first.password, ATTACKER)).toBeTruthy();
    await auth.login("sahte-son@example.invalid", "yanlis-parola", ATTACKER);
    expect(await auth.login(user.email, first.password, ATTACKER)).toBeNull();
  });

  it("parola sıfırlama hesabın tüm IP'lerdeki kilidini açar", async () => {
    const admin: User = { ...user, id: "yonetici", role: "admin" };
    const { auth } = setup();
    await auth.setup(first);
    for (const ip of [ATTACKER, VICTIM]) {
      for (let i = 0; i < 5; i++) await auth.login(user.email, "yanlis-parola", ip);
    }
    const { password } = await auth.resetPassword(admin, "u");
    expect(await auth.login(user.email, password!, VICTIM)).toBeTruthy();
  });
});

describe("yönetici işlemleri (K38)", () => {
  const admin: User = { ...user, id: "yonetici", role: "admin" };

  it("kendini askıya alamaz, kendi rolünü değiştiremez, kendi parolasını sıfırlayamaz", async () => {
    const { auth, audits } = setup();
    expect(await auth.suspendUser(admin, admin.id)).toBe("self");
    expect(await auth.updateUser(admin, admin.id, { role: "agent" })).toBe("self");
    expect(await auth.resetPassword(admin, admin.id)).toEqual({ result: "self" });
    expect(audits).toEqual([]);
  });

  it("son yönetici düşürülemez ve işlem audit'e yazılmaz", async () => {
    const { auth, audits, outcomes } = setup();
    outcomes.active = "last_admin";
    outcomes.update = "last_admin";
    expect(await auth.suspendUser(admin, "baska")).toBe("last_admin");
    expect(await auth.updateUser(admin, "baska", { role: "agent" })).toBe("last_admin");
    expect(audits).toEqual([]);
  });

  it("başarılı işlemler hedefle birlikte audit'e yazılır", async () => {
    const { auth, audits } = setup();
    expect(await auth.updateUser(admin, "baska", { name: " Yeni " })).toBe("ok");
    expect(await auth.updateUser(admin, "baska", { role: "admin" })).toBe("ok");
    expect(await auth.suspendUser(admin, "baska")).toBe("ok");
    expect(await auth.enableUser(admin, "baska")).toBe("ok");
    expect(audits).toEqual(["user.rename", "user.role_change", "user.suspend", "user.enable"]);
  });

  it("geçersiz ad veya rol reddedilir", async () => {
    const { auth } = setup();
    expect(await auth.updateUser(admin, "baska", { name: "  " })).toBe("invalid");
    expect(await auth.updateUser(admin, "baska", { name: "x".repeat(81) })).toBe("invalid");
    expect(await auth.updateUser(admin, "baska", { role: "root" as never })).toBe("invalid");
  });

  it("parola sıfırlama: geçici parola üretir, eski parola geçmez, oturumlar kapanır, kilit açılır", async () => {
    const { auth, sessions, audits } = setup();
    await auth.setup(first);
    const token = (await auth.login(user.email, first.password))!;
    for (let i = 0; i < 5; i++) await auth.login(user.email, "yanlis-parola");
    expect(await auth.login(user.email, first.password)).toBeNull();

    const { result, password } = await auth.resetPassword(admin, "u");
    expect(result).toBe("ok");
    expect(password).toMatch(/^[A-Za-z0-9_-]{12}$/);
    expect(sessions.size).toBe(0);
    expect(await auth.user(token)).toBeNull();
    expect(await auth.login(user.email, first.password)).toBeNull();
    expect(await auth.login(user.email, password!)).toBeTruthy();
    expect(audits).toContain("user.password_reset");
  });

  it("yönetici parola verirse döndürülmez; kısa parola reddedilir", async () => {
    const { auth } = setup();
    expect(await auth.resetPassword(admin, "u", "kisa")).toEqual({ result: "invalid" });
    expect(await auth.resetPassword(admin, "u", "yonetici-verdi")).toEqual({ result: "ok" });
  });

  it("kullanıcı parolasını yalnız mevcut parolayla değiştirir", async () => {
    const { auth, audits } = setup();
    await auth.setup(first);
    expect(await auth.changePassword(user, "yanlis", "yeni-parola-1")).toBe("wrong");
    expect(await auth.changePassword(user, first.password, "kisa")).toBe("invalid");
    expect(await auth.changePassword(user, first.password, "yeni-parola-1")).toBe("ok");
    expect(await auth.login(user.email, first.password)).toBeNull();
    expect(await auth.login(user.email, "yeni-parola-1")).toBeTruthy();
    expect(audits).toContain("user.password_change");
  });

  it("parola değiştirme hatalı denemede girişle aynı sınırla kilitlenir (D2)", async () => {
    const { auth, advance } = setup();
    await auth.setup(first);
    for (let i = 0; i < 5; i++) {
      expect(await auth.changePassword(user, "yanlis", "yeni-parola-1")).toBe("wrong");
    }
    // Doğru parola da kilit sürerken denenmez.
    expect(await auth.changePassword(user, first.password, "yeni-parola-1")).toBe("locked");
    advance(15 * 60_000 + 1);
    expect(await auth.changePassword(user, first.password, "yeni-parola-1")).toBe("ok");
  });

  it("kurulum parolası için genel sayaç kilitler ve başarıyla sıfırlanır (D2)", () => {
    const { auth, advance } = setup();
    for (let i = 0; i < 5; i++) auth.setupAttempt(false);
    expect(auth.setupBlocked()).toBe(true);
    advance(15 * 60_000 + 1);
    expect(auth.setupBlocked()).toBe(false);
    auth.setupAttempt(false);
    auth.setupAttempt(true);
    for (let i = 0; i < 4; i++) auth.setupAttempt(false);
    expect(auth.setupBlocked()).toBe(false);
  });
});
