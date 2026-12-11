/*
 * ADR-014: Zoho bağlantı uçları. Oturum ve rol denetimi app.ts'teki onRequest'tedir
 * (status/connect/disconnect yalnız yönetici). Callback oturum çerezi taşımaz (SameSite=Strict
 * çerez siteler arası yönlendirmede gitmez): kimlik, tek kullanımlık state ve Lax çerezle bağlıdır.
 */
import type { FastifyInstance, FastifyRequest } from "fastify";

import type { User } from "./auth-store.js";
import { CALLBACK_PATH, type ZohoConnection } from "./zoho-connection.js";

const COOKIE = "izgi_zoho";
export const ZOHO_PATHS = {
  status: "/api/zoho/status",
  connect: "/api/zoho/connect",
  callback: CALLBACK_PATH,
  disconnect: "/api/zoho/disconnect",
  /** K45: deneme hesabı kapısını hemen yeniden dene (yönetici; uç app.ts'te). */
  trialCheck: "/api/zoho/trial-check",
} as const;

const cookie = (value: string, maxAge: number) =>
  `${COOKIE}=${value}; HttpOnly; SameSite=Lax; Path=${CALLBACK_PATH}; Max-Age=${maxAge}`;

const stateCookie = (request: FastifyRequest): string | null =>
  new RegExp(`(?:^|;\\s*)${COOKIE}=([A-Za-z0-9_-]+)`).exec(request.headers.cookie ?? "")?.[1] ??
  null;

/** Yönlendirme hedefi sabittir (açık yönlendirme yok); yalnız sabit kodlar eklenir. */
export const PANEL_OK = "/?zoho=ok#/lines";
export const panelFailure = (reason: string) =>
  `/?zoho=hata&neden=${encodeURIComponent(reason)}#/lines`;

export function registerZohoRoutes(
  app: FastifyInstance,
  deps: { zoho: ZohoConnection | null; userOf: (request: FastifyRequest) => User },
): void {
  const { zoho } = deps;

  app.get(ZOHO_PATHS.status, async () =>
    zoho
      ? zoho.status()
      : {
          configured: false,
          connected: false,
          source: null,
          dataCenter: null,
          accountsHost: null,
          apiHost: null,
          connectedAt: null,
          connectedBy: null,
          lastError: null,
          lastErrorAt: null,
        },
  );

  app.post(ZOHO_PATHS.connect, async (request, reply) => {
    if (!zoho) return reply.code(409).send({ code: "not_configured" });
    const { url, state } = await zoho.connect(deps.userOf(request).id);
    return reply.header("Set-Cookie", cookie(state, 600)).send({ url });
  });

  app.get(ZOHO_PATHS.callback, async (request, reply) => {
    const query = request.query as Record<string, unknown>;
    const done = (to: string) =>
      reply.header("Set-Cookie", cookie("", 0)).code(302).header("Location", to).send();
    if (!zoho) return done(panelFailure("gecersiz_istek"));
    const result = await zoho.complete({
      state: query.state,
      cookieState: stateCookie(request),
      code: query.code,
      error: query.error,
    });
    return done(result.ok ? PANEL_OK : panelFailure(result.reason));
  });

  app.post(ZOHO_PATHS.disconnect, async (request, reply) => {
    if (!zoho) return reply.code(409).send({ code: "not_configured" });
    const { removed, revoked } = await zoho.disconnect(deps.userOf(request).id);
    return { removed, revoked };
  });
}
