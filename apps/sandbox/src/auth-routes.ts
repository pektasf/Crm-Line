import type { FastifyInstance, FastifyRequest } from "fastify";

import type { User } from "./auth-store.js";
import { SESSION_SECONDS, type Auth, type CreateResult } from "./auth.js";

const COOKIE = "izgi";
const MESSAGES: Record<CreateResult, string> = {
  created: "Kullanıcı oluşturuldu.",
  invalid: "E-posta, ad veya parola geçersiz (parola en az 8 karakter).",
  exists: "Bu kullanıcı zaten var.",
};

export const sessionToken = (request: FastifyRequest): string | null =>
  new RegExp(`(?:^|;\\s*)${COOKIE}=([A-Za-z0-9_-]+)`).exec(request.headers.cookie ?? "")?.[1] ??
  null;

export const sessionCookie = (value: string, maxAge: number) =>
  `${COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}`;

const text = (v: unknown) => (typeof v === "string" ? v : "");

/** Oturum ve rol denetimi app.ts'teki onRequest'tedir. */
export function registerAuthRoutes(
  app: FastifyInstance,
  deps: {
    auth: Auth;
    setupPassword: (given: string) => boolean;
    body: (raw: unknown) => Record<string, unknown>;
    userOf: (request: FastifyRequest) => User;
  },
): void {
  const { auth } = deps;

  app.get("/api/me", async (request) => ({
    user: await auth.user(sessionToken(request)),
    needsSetup: await auth.needsSetup(),
  }));

  app.post("/api/setup", async (request, reply) => {
    const input = deps.body(request.body);
    // D2: kurulum parolası kaba kuvvetle denenemesin (genel sayaç).
    if (auth.setupBlocked()) {
      return reply
        .code(429)
        .send({ message: "Çok fazla hatalı deneme; 15 dakika sonra yeniden deneyin." });
    }
    const allowed = deps.setupPassword(text(input.panelPassword));
    auth.setupAttempt(allowed);
    if (!allowed) return reply.code(403).send({ message: "Kurulum parolası yanlış." });
    const result = await auth.setup({
      email: text(input.email),
      name: text(input.name),
      password: text(input.password),
    });
    return { result, message: MESSAGES[result] };
  });

  app.post("/api/login", async (request, reply) => {
    const { email, password } = deps.body(request.body);
    // B9: hız sınırı IP + hesap birleşiktir; request.ip soket adresidir (trustProxy kapalı).
    const token = await auth.login(text(email), text(password), request.ip);
    if (!token) {
      return reply
        .code(401)
        .send({ message: "Giriş yapılamadı. 5 hatalı denemede 15 dakika beklenir." });
    }
    return reply.header("Set-Cookie", sessionCookie(token, SESSION_SECONDS)).send({});
  });

  app.post("/api/logout", async (request, reply) => {
    await auth.logout(sessionToken(request)!, deps.userOf(request));
    return reply.header("Set-Cookie", sessionCookie("", 0)).send({});
  });

  app.get("/api/users", async () => auth.users());

  app.post("/api/users", async (request) => {
    const input = deps.body(request.body);
    const result = await auth.createUser(deps.userOf(request), {
      email: text(input.email),
      name: text(input.name),
      password: text(input.password),
      role: input.role === "admin" ? "admin" : "agent",
    });
    return { result, message: MESSAGES[result] };
  });
}
