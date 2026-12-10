/*
 * Kullanıcı yönetimi ve takibi (K38, ADR-016). Yönetici denetimi app.ts'teki onRequest'tedir
 * (ADMIN kümesi); her işlem audit log yazar (auth.ts). Parola ve geçici parola loglanmaz.
 */
import type { FastifyInstance, FastifyRequest } from "fastify";

import { buildActivity, type ActivityStore, type Presence } from "./activity.js";
import type { UserActivityView } from "./activity-types.js";
import type { AdminResult, Auth, PasswordChange } from "./auth.js";
import { sessionCookie } from "./auth-routes.js";
import type { User } from "./auth-store.js";
import type { SandboxStore } from "./store.js";

const MESSAGES: Record<AdminResult, string> = {
  ok: "Tamam.",
  unchanged: "Değişiklik yok.",
  not_found: "Kullanıcı bulunamadı.",
  last_admin: "Son yönetici düşürülemez; önce başka bir yönetici ekleyin.",
  self: "Bu işlem kendi hesabınıza uygulanamaz.",
  invalid: "Ad veya parola geçersiz (ad en çok 80 karakter, parola en az 8).",
};
const PASSWORD_MESSAGES: Record<PasswordChange, string> = {
  ok: "Parola değişti; yeniden giriş yapın.",
  wrong: "Mevcut parola yanlış.",
  invalid: "Yeni parola en az 8 karakter olmalı.",
  locked: "Çok fazla hatalı deneme; 15 dakika sonra yeniden deneyin.",
};

export interface UserRoutesDeps {
  auth: Auth;
  body: (raw: unknown) => Record<string, unknown>;
  userOf: (request: FastifyRequest) => User;
  uuid: (value: unknown) => string | null;
  activity: ActivityStore;
  store: Pick<SandboxStore, "lines" | "listChats">;
  /** Hattın WAHA durumu; ulaşılamazsa "ERROR". */
  lineStatus: (session: string) => Promise<string>;
  presence?: Presence | undefined;
}

const text = (v: unknown) => (typeof v === "string" ? v : "");

export async function userActivity(deps: UserRoutesDeps): Promise<UserActivityView[]> {
  const [people, lines, chats, today, open, response] = await Promise.all([
    deps.activity.people(),
    deps.store.lines(),
    deps.store.listChats(),
    deps.activity.today(),
    deps.activity.openChats(),
    deps.activity.firstResponse(),
  ]);
  const statuses = new Map(
    await Promise.all(
      lines.map(
        async (l) => [l.id, await deps.lineStatus(l.session).catch(() => "ERROR")] as const,
      ),
    ),
  );
  const waiting = new Map<string, Date[]>();
  for (const c of chats) {
    if (c.waitingSince) waiting.set(c.lineId, [...(waiting.get(c.lineId) ?? []), c.waitingSince]);
  }
  return buildActivity({
    people,
    lines,
    statuses,
    waiting,
    open,
    today,
    response,
    presence: deps.presence,
  });
}

export function registerUserRoutes(app: FastifyInstance, deps: UserRoutesDeps): void {
  const { auth } = deps;

  app.get("/api/users/activity", async () => userActivity(deps));

  // Hedef kullanıcı kimliği geçerli UUID değilse sorguya gitmeden reddedilir.
  const target = (request: FastifyRequest) => deps.uuid(deps.body(request.body).id);
  const answer = (result: AdminResult) => ({ result, message: MESSAGES[result] });

  app.post("/api/users/update", async (request) => {
    const input = deps.body(request.body);
    const id = deps.uuid(input.id);
    if (!id) return answer("not_found");
    const patch: { name?: string; role?: "admin" | "agent" } = {};
    if (input.name !== undefined) patch.name = text(input.name);
    if (input.role === "admin" || input.role === "agent") patch.role = input.role;
    else if (input.role !== undefined) return answer("invalid");
    return answer(await auth.updateUser(deps.userOf(request), id, patch));
  });

  app.post("/api/users/suspend", async (request) => {
    const id = target(request);
    return answer(id ? await auth.suspendUser(deps.userOf(request), id) : "not_found");
  });

  app.post("/api/users/enable", async (request) => {
    const id = target(request);
    return answer(id ? await auth.enableUser(deps.userOf(request), id) : "not_found");
  });

  app.post("/api/users/reset-password", async (request) => {
    const input = deps.body(request.body);
    const id = deps.uuid(input.id);
    if (!id) return answer("not_found");
    const { result, password } = await auth.resetPassword(
      deps.userOf(request),
      id,
      input.password === undefined ? undefined : text(input.password),
    );
    // Geçici parola yalnız bu yanıtta döner.
    return { ...answer(result), ...(password && { temporaryPassword: password }) };
  });

  // Her giriş yapmış kullanıcı kendi parolasını değiştirir (yönetici denetimi yok).
  app.post("/api/password", async (request, reply) => {
    const input = deps.body(request.body);
    const result = await auth.changePassword(
      deps.userOf(request),
      text(input.current),
      text(input.next),
    );
    if (result === "ok") reply.header("Set-Cookie", sessionCookie("", 0));
    if (result === "locked") reply.code(429);
    return { result, message: PASSWORD_MESSAGES[result] };
  });
}
