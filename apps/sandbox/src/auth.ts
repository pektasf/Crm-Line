/*
 * ADR-013: e-posta + parola, sunucu taraflı oturum. Parola scrypt ile, oturum belirteci SHA-256
 * özetiyle saklanır. Yalnızca sandbox; asıl ürün ADR-006'yı uygular.
 */
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

import type { AuthStore, Role, User } from "./auth-store.js";

export const SESSION_SECONDS = 12 * 3600;
export const MIN_PASSWORD = 8;
const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60_000;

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

export interface Auth {
  needsSetup(): Promise<boolean>;
  /** Yalnızca hiç parolalı kullanıcı yokken; ilk yönetici. */
  setup(user: Omit<NewUser, "role">): Promise<CreateResult>;
  /** Oturum belirteci; hatalı bilgide veya kilitte null. */
  login(email: string, password: string): Promise<string | null>;
  user(token: string | null): Promise<User | null>;
  logout(token: string, user: User): Promise<void>;
  users(): Promise<User[]>;
  createUser(by: User, user: NewUser): Promise<CreateResult>;
  /** Askıya alır ve oturumlarını kapatır; kendini kapatamaz. */
  disableUser(by: User, userId: string): Promise<boolean>;
  audit(user: User, action: string, chatId?: string): Promise<void>;
}

export function createAuth(store: AuthStore, now: () => number = Date.now): Auth {
  const failures = new Map<string, { count: number; until: number }>();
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
    async login(email, password) {
      const key = email.trim().toLowerCase();
      const failed = failures.get(key);
      if (failed && failed.count >= MAX_FAILURES && now() < failed.until) return null;
      const found = await store.credentials(key);
      // Kullanıcı yoksa da özet hesaplanır: yanıt süresi e-postayı ele vermez.
      const ok = await verifyPassword(password, found?.passwordHash ?? `AAAA:${"A".repeat(43)}=`);
      if (!found || !ok) {
        const count = failed && now() < failed.until ? failed.count + 1 : 1;
        if (failures.size > 1000) failures.clear();
        failures.set(key, { count, until: now() + LOCK_MS });
        return null;
      }
      failures.delete(key);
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
    async disableUser(by, userId) {
      if (by.id === userId || !(await store.disableUser(userId))) return false;
      await store.audit({ userId: by.id, action: "user.disable", targetId: userId });
      return true;
    },
    audit: (user, action, chatId) => store.audit({ userId: user.id, action, chatId }),
  };
}
