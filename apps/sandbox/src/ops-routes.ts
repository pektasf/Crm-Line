/*
 * Yönetici işletme uçları (K38): kapatma anahtarı, Zoho sahip eşitleme, hat kopukluk aralıkları.
 * Yönetici denetimi app.ts'teki onRequest'tedir (ADMIN kümesi); işlemler audit log yazar.
 */
import type { FastifyInstance, FastifyRequest } from "fastify";

import type { GapView, OpsView } from "./activity-types.js";
import type { Auth } from "./auth.js";
import type { User } from "./auth-store.js";
import type { Changes } from "./changes.js";
import { engage, type KillSwitch } from "./kill-switch.js";
import type { LineWatch } from "./line-watch.js";
import type { OwnerSyncControl, SyncNowResult } from "./owner-sync-control.js";
import type { Sender } from "./sender.js";
import type { SandboxStore } from "./store.js";

const SYNC_MESSAGES: Record<SyncNowResult, string> = {
  done: "Sahipler Zoho ile eşitlendi.",
  partial: "Eşitleme kısmi kaldı (sohbet sayısı çok); zamanlanmış tur sürdürür.",
  busy: "Bir eşitleme sürüyor; birkaç saniye bekleyin.",
  cooldown: "Çok sık istendi; 30 saniye bekleyin.",
  blocked: "Zoho kapalı, doğrulanmadı veya kapatma anahtarı açık; eşitlenmedi.",
};

export interface OpsDeps {
  auth: Auth;
  body: (raw: unknown) => Record<string, unknown>;
  userOf: (request: FastifyRequest) => User;
  kill?: KillSwitch | undefined;
  sender: Sender;
  changes?: Changes | undefined;
  ownerSync?: OwnerSyncControl | undefined;
  lineWatch?: LineWatch | undefined;
  store: Pick<SandboxStore, "lines">;
}

export function opsView(deps: Pick<OpsDeps, "kill" | "ownerSync">): OpsView {
  const state = deps.kill?.state() ?? { on: false, at: null };
  return {
    killed: state.on,
    killedAt: state.at,
    ownerSync: deps.ownerSync?.stats() ?? null,
  };
}

export function registerOpsRoutes(app: FastifyInstance, deps: OpsDeps): void {
  app.get("/api/ops", async () => opsView(deps));

  app.post("/api/kill-switch", async (request, reply) => {
    if (!deps.kill) return reply.code(404).send();
    const on = deps.body(request.body).on === true;
    engage(deps.kill, deps.sender, on);
    await deps.auth.audit(deps.userOf(request), on ? "kill_switch.on" : "kill_switch.off");
    deps.changes?.notify();
    return opsView(deps);
  });

  app.post("/api/owner-sync", async (request, reply) => {
    if (!deps.ownerSync) return reply.code(404).send();
    const result = await deps.ownerSync.syncNow();
    if (result === "done" || result === "partial") {
      await deps.auth.audit(deps.userOf(request), "owner_sync.manual");
      deps.changes?.notify();
    }
    return { result, message: SYNC_MESSAGES[result], ...opsView(deps) };
  });

  app.get("/api/lines/:id/gaps", async (request, reply): Promise<GapView[] | undefined> => {
    const id = (request.params as { id?: unknown }).id;
    const line = (await deps.store.lines()).find((l) => l.id === id);
    if (!line) return reply.code(404).send();
    return deps.lineWatch?.gaps(line.id) ?? [];
  });
}
