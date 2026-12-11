/*
 * ADR-013: e-posta + parola, sunucu taraflı oturum. Parola scrypt ile, oturum belirteci SHA-256
 * özetiyle saklanır. Yalnızca sandbox; asıl ürün ADR-006'yı uygular.
 */
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

import { createFailureLimiter } from "./rate-limit.js";
import type { AdminOutcome, AuthStore, Role, User } from "./auth-store.js";

export const SESSION_SECONDS = 12 * 3600;
export const MIN_PASSWORD = 8;
export const MAX_FAILURES = 5;
export const LOCK_MS = 15 * 60_000;
/**
 * Giriş hız sınırı (B9). Hesap kilidi yalnız (IP, e-posta) çiftine uygulanır: başka IP'den gelen
 * hatalar gerçek kullanıcıyı kilitlemez (hesap kilitleme DoS'u). Parola püskürtmeyi IP sayacı
 * (tüm hesaplar), çok IP'ye dağıtılmış denemeyi hesap üst sınırı durdurur. Hesap üst sınırı
 * hâlâ bir DoS yoludur, ancak tek IP 20'de kesildiği için en az üç ayrı IP ister (kabul).
 */
const MAX_IP_FAILURES = 20;
const MAX_ACCOUNT_FAILURES = 50;

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 32, (error, key) => (error ? reject(error) : resolve(key))),
  );

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("base64")}:${(await derive(password, salt)).toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, key] = stored.split(":").map((v) => Buffer.from(v, "base64"));
  if (!salt || key?.length !== 32) return false;
  return timingSafeEqual(await derive(password, salt), key);
}

const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

export interface NewUser {
  email: string;
  name: string;
  password: string;
  role: Role;
}

export type CreateResult = "created" | "invalid" | "exists";
/** Yönetici işlemi sonucu; "self": kendine uygulanamaz (kendini askıya alma, kendi rolü). */
export type AdminResult = AdminOutcome | "self" | "invalid";
export type PasswordChange = "ok" | "wrong" | "invalid" | "locked";

export interface Auth {
  needsSetup(): Promise<boolean>;
  /** Kurulum parolası denemeleri için genel sayaç (D2): kilitliyse true. */
  setupBlocked(): boolean;
  /** Yanlış kurulum parolası denemesini sayar; doğruysa sayacı sıfırlar. */
  setupAttempt(ok: boolean): void;
  /** Yalnızca hiç parolalı kullanıcı yokken; ilk yönetici. */
  setup(user: Omit<NewUser, "role">): Promise<CreateResult>;
  /**
   * Oturum belirteci; hatalı bilgide veya kilitte null. `ip` istemcinin soket adresidir
   * (vekil yok, yerel); verilmezse tüm denemeler aynı "bilinmeyen" IP'den sayılır.
   */
  login(email: string, password: string, ip?: string): Promise<string | null>;
  user(token: string | null): Promise<User | null>;
  logout(token: string, user: User): Promise<void>;
  users(): Promise<User[]>;
  createUser(by: User, user: NewUser): Promise<CreateResult>;
  /** Ad ve rol; kendi rolünü ve son yöneticiyi değiştiremez. */
  updateUser(by: User, userId: string, patch: { name?: string; role?: Role }): Promise<AdminResult>;
  /** Askıya alır ve oturumlarını kapatır; kendini ve son yöneticiyi alamaz. */
  suspendUser(by: User, userId: string): Promise<AdminResult>;
  enableUser(by: User, userId: string): Promise<AdminResult>;
  /**
   * Parola sıfırlar ve tüm oturumları kapatır. Parola verilmezse üretilir ve yalnız burada
   * döner (yönetici kullanıcıya iletir; saklanmaz, loglanmaz).
   */
  resetPassword(
    by: User,
    userId: string,
    password?: string,
  ): Promise<{ result: AdminResult; password?: string }>;
  /** Kullanıcı kendi parolasını değiştirir; tüm oturumları kapanır, yeniden giriş gerekir. */
  changePassword(user: User, current: string, next: string): Promise<PasswordChange>;
  /** targetId: sohbet dışı hedef (ör. hat kimliği); metin/telefon verilmez. */
  audit(user: User, action: string, chatId?: string, targetId?: string): Promise<void>;
}

export function createAuth(store: AuthStore, now: () => number = Date.now): Auth {
  const limiter = createFailureLimiter({ maxFailures: MAX_FAILURES, lockMs: LOCK_MS, now });
  const ipLimiter = createFailureLimiter({ maxFailures: MAX_IP_FAILURES, lockMs: LOCK_MS, now });
  const accountLimiter = createFailureLimiter({
    maxFailures: MAX_ACCOUNT_FAILURES,
    lockMs: LOCK_MS,
    now,
  });
  // Çift anahtarı: IP önce, ayraç "|" (e-postada "|" olabilir; IP'de olmaz, ayrıştırma IP'den yapılır).
  const pairKey = (ip: string, email: string) => `login:${ip}|${email}`;
  const clearAccount = (email: string) => {
    limiter.clearWhere(
      (key) => key.startsWith("login:") && key.slice(key.indexOf("|") + 1) === email,
    );
    accountLimiter.clear(email);
  };
  // Kurulum parolası için tek genel anahtar: IP/e-posta yok, herkes aynı sayacı paylaşır.
  const SETUP_KEY = "setup";
  let setupRunning = false;

  async function create(input: NewUser, by: string | null): Promise<CreateResult> {
    const email = input.email.trim().toLowerCase();
    const name = input.name.trim();
    if (!/^[^\s@]+@[^\s@]+$/.test(email) || email.length > 200) return "invalid";
    if (!name || name.length > 80) return "invalid";
    if (input.password.length < MIN_PASSWORD || input.password.length > 200) return "invalid";
    const passwordHash = await hashPassword(input.password);
    const id = await store.createUser({ email, name, role: input.role, passwordHash });
    if (!id) return "exists";
    await store.audit({ userId: by ?? id, action: "user.create", targetId: id });
    return "created";
  }

  return {
    needsSetup: async () => !(await store.hasCredentials()),
    setupBlocked: () => limiter.blocked(SETUP_KEY),
    setupAttempt(ok) {
      if (ok) limiter.clear(SETUP_KEY);
      else limiter.fail(SETUP_KEY);
    },
    async setup(input) {
      if (setupRunning) return "exists";
      setupRunning = true;
      try {
        if (await store.hasCredentials()) return "exists";
        return await create({ ...input, role: "admin" }, null);
      } finally {
        setupRunning = false;
      }
    },
    async login(email, password, ip = "unknown") {
      const key = email.trim().toLowerCase();
      const pair = pairKey(ip, key);
      if (limiter.blocked(pair) || ipLimiter.blocked(ip) || accountLimiter.blocked(key)) {
        return null;
      }
      const found = await store.credentials(key);
      // Kullanıcı yoksa da özet hesaplanır: yanıt süresi e-postayı ele vermez.
      const ok = await verifyPassword(password, found?.passwordHash ?? `AAAA:${"A".repeat(43)}=`);
      if (!found || !ok) {
        limiter.fail(pair);
        ipLimiter.fail(ip);
        accountLimiter.fail(key);
        return null;
      }
      // IP sayacı bilerek sıfırlanmaz: geçerli bir hesapla püskürtme sayacı aklanmasın.
      limiter.clear(pair);
      accountLimiter.clear(key);
      const token = randomBytes(32).toString("base64url");
      await store.createSession(tokenHash(token), found.userId, SESSION_SECONDS);
      await store.audit({ userId: found.userId, action: "auth.login" });
      return token;
    },
    user: async (token) => (token ? store.sessionUser(tokenHash(token)) : null),
    async logout(token, user) {
      await store.revokeSession(tokenHash(token));
      await store.audit({ userId: user.id, action: "auth.logout" });
    },
    users: () => store.listUsers(),
    createUser: (by, input) => create(input, by.id),
    async updateUser(by, userId, patch) {
      const name = patch.name?.trim();
      if (name !== undefined && (!name || name.length > 80)) return "invalid";
      if (patch.role && patch.role !== "admin" && patch.role !== "agent") return "invalid";
      if (patch.role && userId === by.id && patch.role !== by.role) return "self";
      const result = await store.updateUser(userId, {
        ...(name !== undefined && { name }),
        ...(patch.role && { role: patch.role }),
      });
      if (result === "ok") {
        const action = patch.role ? "user.role_change" : "user.rename";
        await store.audit({ userId: by.id, action, targetId: userId });
      }
      return result;
    },
    async suspendUser(by, userId) {
      if (by.id === userId) return "self";
      const result = await store.setActive(userId, false);
      if (result === "ok")
        await store.audit({ userId: by.id, action: "user.suspend", targetId: userId });
      return result;
    },
    async enableUser(by, userId) {
      const result = await store.setActive(userId, true);
      if (result === "ok")
        await store.audit({ userId: by.id, action: "user.enable", targetId: userId });
      return result;
    },
    async resetPassword(by, userId, given) {
      if (by.id === userId) return { result: "self" };
      const temporary = given === undefined || given === "";
      const password = temporary ? randomBytes(9).toString("base64url") : given;
      if (password.length < MIN_PASSWORD || password.length > 200) return { result: "invalid" };
      const email = await store.setPassword(userId, await hashPassword(password));
      if (!email) return { result: "not_found" };
      // Unutulan parola yüzünden kilitlenmiş kullanıcı yeni parolayla hemen girebilsin.
      clearAccount(email.trim().toLowerCase());
      limiter.clear(`pw:${userId}`);
      await store.audit({ userId: by.id, action: "user.password_reset", targetId: userId });
      return temporary ? { result: "ok", password } : { result: "ok" };
    },
    async changePassword(user, current, next) {
      if (next.length < MIN_PASSWORD || next.length > 200) return "invalid";
      // D2: mevcut parola denemesi giriş ile aynı sınıra tabidir (anahtar: kullanıcı kimliği).
      const key = `pw:${user.id}`;
      if (limiter.blocked(key)) return "locked";
      const stored = await store.passwordHash(user.id);
      if (!stored || !(await verifyPassword(current, stored))) {
        limiter.fail(key);
        return "wrong";
      }
      limiter.clear(key);
      await store.setPassword(user.id, await hashPassword(next));
      await store.audit({ userId: user.id, action: "user.password_change", targetId: user.id });
      return "ok";
    },
    audit: (user, action, chatId, targetId) =>
      store.audit({ userId: user.id, action, chatId, targetId }),
  };
}
