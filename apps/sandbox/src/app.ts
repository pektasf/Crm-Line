import { createHash, timingSafeEqual } from "node:crypto";

import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";

import type { ActivityStore, Presence } from "./activity.js";
import { registerAuthRoutes, sessionToken } from "./auth-routes.js";
import type { User } from "./auth-store.js";
import type { Auth } from "./auth.js";
import type { Changes } from "./changes.js";
import { isValidWahaSignature } from "./crypto.js";
import type { KillSwitch } from "./kill-switch.js";
import type { LineWatch } from "./line-watch.js";
import { registerOpsRoutes } from "./ops-routes.js";
import type { ReportsStore } from "./reports.js";
import { registerReportsRoutes } from "./reports-routes.js";
import type { OwnerSyncControl } from "./owner-sync-control.js";
import { createIngest } from "./ingest.js";
import { downloadName, mediaKind, type MediaStore } from "./media.js";
import { registerNotesRoutes } from "./notes-routes.js";
import type { NotesStore } from "./notes-store.js";
import { MAX_SEND_BYTES, outgoingFile } from "./outgoing.js";
import type { OwnerPeriodView, SendingLimitsView, StateView } from "./api-types.js";
import { LIMITS, SEND_RESULTS, type Sender, type SendResult } from "./sender.js";
import type { SandboxStore } from "./store.js";
import type { WahaClient } from "./waha-client.js";
import { registerUserRoutes } from "./users-routes.js";
import { InvalidEventError, parseWahaEvent } from "./waha-event.js";
import type { ZohoConnection } from "./zoho-connection.js";
import { registerZohoRoutes, ZOHO_PATHS } from "./zoho-routes.js";

export const INGEST_PATH = "/ingest/waha";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface SandboxDeps {
  media: MediaStore;
  /** Derlenmiş arayüz dosyaları (yol → içerik). */
  assets: Map<string, { type: string; body: Buffer | string }>;
  hmacKey: string;
  /** Yalnızca ilk yöneticiyi kurarken sorulur. */
  panelPassword: string;
  auth: Auth;
  port: number;
  store: SandboxStore;
  /** Hattın oturumuna bağlı istemci. */
  waha: (session: string) => WahaClient;
  sender: Sender;
  /** chatId null: Zoho'nun genel durumu; aksi hâlde sohbetin bekleme nedeni. */
  zohoNote: (chatId: string | null) => string | null;
  leadUrl: (leadId: string) => string | null;
  /** Zoho bağlantısı (ADR-014); null: ZOHO_CLIENT_ID/SECRET yok, özellik kapalı. */
  zoho?: ZohoConnection | null;
  backfillNote?: () => string | null;
  /** K40 ilk aktarım durumu; verilmezse null. */
  firstTransfer?: () => StateView["firstTransfer"];
  changes?: Changes;
  /** İç not, etiket ve hazır yanıt (ADR-015). Verilmezse uçlar kapalıdır. */
  notes?: NotesStore;
  /** Kullanıcı takibi sorguları (K38). */
  activity: ActivityStore;
  /** Rapor sayımları (ADR-020). */
  reports: ReportsStore;
  presence?: Presence;
  /** Kapatma anahtarı (gönderim kapısı main.ts'te killable ile sarılıdır). */
  kill?: KillSwitch;
  ownerSync?: OwnerSyncControl;
  lineWatch?: LineWatch;
  /** Yalnızca hata adı/kodu alır; mesaj metni, kimlik veya yük verilmez. */
  logError: (context: string, code: string) => void;
}

function samePassword(given: string, password: string): boolean {
  const hash = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(hash(given), hash(password));
}

/** Durum değiştiren yöntemler Origin denetimine tabidir. */
const WRITES = new Set(["POST", "PUT", "PATCH", "DELETE"]);
/** Oturumsuz açık uçlar (arayüz dosyaları da açıktır). */
const PUBLIC = new Set(["/api/me", "/api/login", "/api/setup", ZOHO_PATHS.callback]);
/** Yalnızca yönetici. Danışman yalnız kendi hattının durumunu görür (K36). */
const ADMIN = new Set([
  "/api/events",
  "/api/media/:id",
  "/api/chats/:id/avatar",
  "/api/chats/:id/history",
  "/api/chats/:id/info",
  "/api/reply",
  "/api/reply-file",
  "/api/lines",
  "/api/lines/connect",
  "/api/lines/disconnect",
  "/api/lines/:id/qr",
  "/api/sending",
  "/api/sending/limits",
  "/api/users",
  ZOHO_PATHS.status,
  ZOHO_PATHS.connect,
  ZOHO_PATHS.disconnect,
  "/api/users/activity",
  "/api/reports/volume",
  "/api/reports/first-response",
  "/api/users/update",
  "/api/users/suspend",
  "/api/users/enable",
  "/api/users/reset-password",
  "/api/ops",
  "/api/kill-switch",
  "/api/owner-sync",
  "/api/lines/:id/gaps",
]);

const errorCode = (e: unknown): string => {
  const code = (e as { code?: unknown } | null)?.code;
  if (typeof code === "string") return code;
  if (!(e instanceof Error)) return typeof e;
  return /^waha_http_\d+$/.test(e.message) ? e.message : e.name;
};

export function buildApp(deps: SandboxDeps): FastifyInstance {
  const app = Fastify({ logger: false, bodyLimit: 1024 * 1024 });
  const hosts = new Set([`127.0.0.1:${deps.port}`, `localhost:${deps.port}`]);

  app.removeAllContentTypeParsers();
  app.addContentTypeParser("*", { parseAs: "buffer" }, (_req, body, done) => done(null, body));

  const users = new WeakMap<FastifyRequest, User>();
  const userOf = (request: FastifyRequest) => users.get(request)!;

  app.addHook("onRequest", async (request, reply) => {
    reply.headers({
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        "default-src 'none'; script-src 'self'; connect-src 'self'; img-src 'self'; media-src 'self'; style-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "same-origin",
    });
    // Ingest, kapsayıcıdan host.docker.internal ile gelir ve HMAC ile korunur.
    if (request.method === "POST" && request.url === INGEST_PATH) return;
    // DNS rebinding ve siteler arası POST engellenir.
    const host = request.headers.host ?? "";
    if (!hosts.has(host)) return reply.code(421).send();
    if (WRITES.has(request.method) && request.headers.origin !== `http://${host}`) {
      return reply.code(403).send();
    }
    // Yönlendiricinin eşlediği yol esas alınır; kodlanmış adres denetimi atlatamaz.
    const path = request.routeOptions.url ?? "";
    if (deps.assets.has(path) || PUBLIC.has(path)) return;
    const user = await deps.auth.user(sessionToken(request));
    if (!user) return reply.code(401).send({ code: "login_required" });
    if (ADMIN.has(path) && user.role !== "admin")
      return reply.code(403).send({ code: "forbidden" });
    users.set(request, user);
    deps.presence?.touch(user.id);
  });

  app.setErrorHandler((error, _request, reply) => {
    deps.logError("istek", errorCode(error));
    return reply.code(500).send({ code: "internal_error" });
  });

  app.post(INGEST_PATH, async (request, reply) => {
    const raw = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);
    if (!isValidWahaSignature(raw, request.headers["x-webhook-hmac"], deps.hmacKey)) {
      return reply.code(401).send({ code: "invalid_signature" });
    }
    let parsed;
    let line;
    try {
      const body: unknown = JSON.parse(raw.toString("utf8"));
      const session = (body as { session?: unknown } | null)?.session;
      line = (await deps.store.lines()).find((l) => l.session === session);
      // Tanımadığımız oturumun mesajı alınmaz.
      if (!line) return reply.code(200).send({ result: "ignored" });
      parsed = parseWahaEvent(body, line.session);
    } catch (error) {
      if (!(error instanceof InvalidEventError || error instanceof SyntaxError)) throw error;
      deps.logError("ingest", "invalid_event");
      return reply.code(400).send({ code: "invalid_event" });
    }
    // Ham yük saklanmaz (düz metin içerir). Kayıt hatasında 500 döner, WAHA yeniden dener.
    if (parsed.kind === "ignored") return reply.code(200).send({ result: "ignored" });
    if (parsed.kind === "ack") {
      await deps.store.saveDelivery(parsed.messageId, parsed.status);
      return reply.code(200).send({ result: "saved" });
    }
    const ingest = createIngest({
      store: deps.store,
      media: deps.media,
      waha: deps.waha(line.session),
      channelId: line.id,
    });
    const isNew = await ingest(parsed.message);
    return reply.code(200).send({ result: isNew ? "saved" : "duplicate" });
  });

  const uuid = (v: unknown) => (typeof v === "string" && UUID.test(v) ? v : null);
  const json = (body: unknown): Record<string, unknown> => {
    try {
      const value: unknown = JSON.parse(Buffer.isBuffer(body) ? body.toString("utf8") : "");
      return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  };
  const idOf = (params: unknown) => uuid((params as { id?: unknown }).id);

  registerAuthRoutes(app, {
    auth: deps.auth,
    setupPassword: (given) => samePassword(given, deps.panelPassword),
    body: json,
    userOf,
  });

  registerZohoRoutes(app, { zoho: deps.zoho ?? null, userOf });
  if (deps.notes) {
    registerNotesRoutes(app, {
      notes: deps.notes,
      chatLine: (chatId) => deps.store.chatLine(chatId),
      audit: (user, action, chatId) => deps.auth.audit(user, action, chatId),
      body: json,
      userOf,
      changes: deps.changes,
    });
  }
  registerUserRoutes(app, {
    auth: deps.auth,
    body: json,
    userOf,
    uuid,
    activity: deps.activity,
    store: deps.store,
    lineStatus: (session) => deps.waha(session).status(),
    presence: deps.presence,
  });
  registerReportsRoutes(app, deps.reports);
  registerOpsRoutes(app, {
    auth: deps.auth,
    body: json,
    userOf,
    kill: deps.kill,
    sender: deps.sender,
    changes: deps.changes,
    ownerSync: deps.ownerSync,
    lineWatch: deps.lineWatch,
    store: deps.store,
  });

  for (const [path, asset] of deps.assets) {
    app.get(path, async (_request, reply) => reply.type(asset.type).send(asset.body));
  }

  /** İçerik uçları yalnız yöneticiye açıktır (ADMIN); burada sohbetin varlığı denetlenir. */
  const chatOf = async (chatId: string | null) =>
    chatId ? await deps.store.chatLine(chatId) : null;
  const linesFor = async (user: User) =>
    Promise.all(
      (await deps.store.lines())
        .filter((l) => user.role === "admin" || l.userId === user.id)
        .map(async ({ id, name, userId, session }) => ({
          id,
          name,
          userId,
          status: await deps.waha(session).status(),
        })),
    );

  // Oturum denetimi onRequest'tedir. Gövdede veri yoktur.
  app.get("/api/events", (request, reply) => {
    reply.hijack();
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    reply.raw.write("retry: 3000\n\n");
    const off = deps.changes?.subscribe(() => reply.raw.write("data: change\n\n"));
    const beat = setInterval(() => reply.raw.write(": canli\n\n"), 25_000);
    request.raw.on("close", () => {
      clearInterval(beat);
      off?.();
    });
  });

  app.get("/api/state", async (request): Promise<StateView> => {
    const { chat, read } = request.query as { chat?: unknown; read?: unknown };
    const user = userOf(request);
    if (user.role !== "admin") {
      const lines = await linesFor(user);
      return {
        lines,
        sending: false,
        killed: false,
        zohoNote: null,
        backfillNote: null,
        firstTransfer: null,
        chats: [],
        messages: [],
        tags: [],
      };
    }
    const requested = uuid(chat);
    const target = await chatOf(requested);
    const selected = target ? requested : null;
    // Okundu bilgisi hattın danışmanınındır: yöneticinin izlemesi başkasının sayacını sıfırlamaz.
    if (selected && read === "1" && (!target!.userId || target!.userId === user.id)) {
      await deps.store.markRead(selected);
    }
    const [lines, chats, messages, tags, tagIds] = await Promise.all([
      linesFor(user),
      deps.store.listChats(),
      selected ? deps.store.listMessages(selected) : [],
      deps.notes?.listTags() ?? [],
      deps.notes?.tagIdsByChat() ?? new Map<string, string[]>(),
    ]);
    return {
      lines,
      sending: deps.sender.enabled(),
      killed: deps.kill?.active() ?? false,
      zohoNote: deps.zohoNote(null),
      backfillNote: deps.backfillNote?.() ?? null,
      firstTransfer: deps.firstTransfer?.() ?? null,
      chats: chats.map(({ leadId, syncError, lastAt, waitingSince, ...c }) => ({
        ...c,
        tagIds: tagIds.get(c.id) ?? [],
        lastAt: lastAt.toISOString(),
        waitingSince: waitingSince?.toISOString() ?? null,
        leadUrl: leadId ? deps.leadUrl(leadId) : null,
        zohoError: deps.zohoNote(c.id) ?? (syncError ? `Alan yazılamadı: ${syncError}` : null),
      })),
      tags,
      messages: messages.map(({ mime, sentAt, ...m }) => ({
        ...m,
        media: mime ? mediaKind(mime) : null,
        sentAt: sentAt.toISOString(),
      })),
    };
  });

  app.get("/api/media/:id", async (request, reply) => {
    const id = idOf(request.params);
    const found = id ? await deps.store.mediaOf(id) : null;
    const kind = found ? mediaKind(found.mime) : null;
    if (!found || !kind) return reply.code(404).send();
    // Belgeler tarayıcıda açılmaz, indirilir.
    const name = encodeURIComponent(downloadName(found.fileName, found.mime));
    reply.header(
      "Content-Disposition",
      kind === "file" ? `attachment; filename*=UTF-8''${name}` : "inline",
    );
    return reply.type(found.mime).send(await deps.media.read(found.key));
  });

  app.get("/api/chats/:id/avatar", async (request, reply) => {
    const target = await chatOf(idOf(request.params));
    const picture = target ? await deps.waha(target.session).avatar(target.ref) : null;
    return picture ? reply.type(picture.type).send(picture.data) : reply.code(404).send();
  });

  app.get("/api/chats/:id/history", async (request, reply) => {
    const id = idOf(request.params);
    if (!id || !(await chatOf(id))) return reply.code(404).send();
    return (await deps.store.ownerHistory(id)).map(
      ({ from, to, lastOutboundAt, ...period }): OwnerPeriodView => ({
        ...period,
        from: from?.toISOString() ?? null,
        to: to?.toISOString() ?? null,
        lastOutboundAt: lastOutboundAt?.toISOString() ?? null,
      }),
    );
  });

  app.get("/api/chats/:id/info", async (request, reply) => {
    const target = await chatOf(idOf(request.params));
    if (!target) return reply.code(404).send();
    return {
      phone: await deps
        .waha(target.session)
        .phoneOf(target.ref)
        .catch(() => null),
    };
  });

  const lineById = async (id: unknown) =>
    (await deps.store.lines()).find((l) => l.id === id) ?? null;

  app.get("/api/lines", async (request) => linesFor(userOf(request)));

  app.post("/api/lines", async (request) => {
    const { userId } = json(request.body);
    const created = await deps.store.createLine(uuid(userId) ?? "");
    if (created) await deps.auth.audit(userOf(request), "line.create");
    return { ok: created };
  });

  app.get("/api/lines/:id/qr", async (request, reply) => {
    const line = await lineById(idOf(request.params));
    const png = line ? await deps.waha(line.session).qr() : null;
    return png ? reply.type("image/png").send(png) : reply.code(404).send();
  });

  for (const [path, action, record] of [
    ["/api/lines/connect", "connect", "line.connect"],
    ["/api/lines/disconnect", "logout", "line.disconnect"],
  ] as const) {
    app.post(path, async (request, reply) => {
      const line = await lineById(json(request.body).id);
      if (!line) return reply.code(404).send();
      await deps.waha(line.session)[action]();
      await deps.auth.audit(userOf(request), record);
      return {};
    });
  }

  app.post("/api/sending", async (request) => {
    deps.sender.setEnabled(json(request.body).enabled === true);
    deps.changes?.notify();
    return {};
  });

  // Salt okunur; sayaç anahtarı oturum adıdır (lineOf), yanıt hat kimliğiyle verilir (ADR-019).
  app.get("/api/sending/limits", async (): Promise<SendingLimitsView> => {
    const { perHour, perDay, minGapMs, maxLength } = LIMITS;
    return {
      limits: { perHour, perDay, minGapMs, maxLength },
      enabled: deps.sender.enabled(),
      lines: (await deps.store.lines()).map((line) => ({
        lineId: line.id,
        ...deps.sender.usage(line.session),
      })),
    };
  });

  // Gövde ham dosyadır; Origin ve parola denetimi onRequest'te yapılır.
  app.post("/api/reply-file", { bodyLimit: MAX_SEND_BYTES }, async (request) => {
    const { chat, name } = request.query as { chat?: unknown; name?: unknown };
    const id = uuid(chat);
    const file = outgoingFile(
      request.headers["content-type"] ?? "",
      typeof name === "string" ? name : null,
      Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0),
    );
    const result: SendResult = !id
      ? "no_target"
      : !(await chatOf(id))
        ? "no_target"
        : file
          ? await deps.sender.sendFile(id, file)
          : "bad_file";
    if (result === "sent") await deps.auth.audit(userOf(request), "message.send_file", id!);
    return { result, message: SEND_RESULTS[result] };
  });

  app.post("/api/reply", async (request) => {
    const { chat, text } = json(request.body);
    const id = uuid(chat);
    const result: SendResult = (await chatOf(id))
      ? await deps.sender.send(id!, typeof text === "string" ? text : "")
      : "no_target";
    if (result === "sent") await deps.auth.audit(userOf(request), "message.send", id!);
    return { result, message: SEND_RESULTS[result] };
  });

  return app;
}
