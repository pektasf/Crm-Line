/* Rapor uçları (ADR-020): yalnız yönetici (app.ts ADMIN listesi), salt okunur, audit yazmaz. */
import type { FastifyInstance } from "fastify";

import { buildFirstResponse, buildVolume, parseDays, type ReportsStore } from "./reports.js";

export function registerReportsRoutes(app: FastifyInstance, reports: ReportsStore): void {
  app.get("/api/reports/volume", async (request, reply) => {
    const days = parseDays((request.query as { days?: unknown } | undefined)?.days);
    if (!days) return reply.code(400).send({ code: "invalid_days" });
    const { days: rows, since } = await reports.volume(days);
    return buildVolume(rows, since);
  });

  app.get("/api/reports/first-response", async () =>
    buildFirstResponse(await reports.firstResponse()),
  );
}
