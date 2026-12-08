import { createHash, timingSafeEqual } from "node:crypto";

import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";

import { registerAuthRoutes, sessionToken } from "./auth-routes.js";
import type { User } from "./auth-store.js";
import type { Auth } from "./auth.js";
import { isValidWahaSignature } from "./crypto.js";
import { createIngest } from "./ingest.js";
import { downloadName, mediaKind, type MediaStore } from "./media.js";
import { MAX_SEND_BYTES, outgoingFile } from "./outgoing.js";
import type { OwnerPeriodView, StateView } from "./api-types.js";
import { SEND_RESULTS, type Sender, type SendResult } from "./sender.js";
import type { SandboxStore } from "./store.js";
import type { WahaClient } from "./waha-client.js";
import { InvalidEventError, parseWahaEvent } from "./waha-event.js";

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
  waha: WahaClient;
  sender: Sender;
  /** chatId null: Zoho'nun genel durumu; aksi hâlde sohbetin bekleme nedeni. */
  zohoNote: (chatId: string | null) => string | null;
  leadUrl: (leadId: string) => string | null;
  backfillNote?: () => string | null;
  /** Yalnızca hata adı/kodu alır; mesaj metni, kimlik veya yük verilmez. */
  logError: (context: string, code: string) => void;
}

function samePassword(given: string, password: string): boolean {
  const hash = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(hash(given), hash(password));
}

/** Oturumsuz açık uçlar (arayüz dosyaları da açıktır). */
const PUBLIC = new Set(["/api/me", "/api/login", "/api/setup"]);
/** Yalnızca yönetici. */
const ADMIN = new Set([
  "/api/connect",
  "/api/disconnect",
  "/api/sending",
  "/api/users",
  "/api/users/disable",
  "/qr.png",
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
    if (request.method === "POST" && request.headers.origin !== `http://${host}`) {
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
  });

  app.setErrorHandler((error, _request, reply) => {
    deps.logError("istek", errorCode(error));
    return reply.code(500).send({ code: "internal_error" });
  });

  const ingest = createIngest(deps);

  app.post(INGEST_PATH, async (request, reply) => {
    const raw = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);
    if (!isValidWahaSignature(raw, request.headers["x-webhook-hmac"], deps.hmacKey)) {
      return reply.code(401).send({ code: "invalid_signature" });
    }
    let parsed;
    try {
      parsed = parseWahaEvent(JSON.parse(raw.toString("utf8")));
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

  for (const [path, asset] of deps.assets) {
    app.get(path, async (_request, reply) => reply.type(asset.type).send(asset.body));
  }

  app.get("/api/state", async (request): Promise<StateView> => {
    const { chat, read } = request.query as { chat?: unknown; read?: unknown };
    const selected = uuid(chat);
    if (selected && read === "1") await deps.store.markRead(selected);
    const [status, chats, messages] = await Promise.all([
      deps.waha.status(),
      deps.store.listChats(),
      selected ? deps.store.listMessages(selected) : [],
    ]);
    return {
      status,
      sending: deps.sender.enabled(),
      zohoNote: deps.zohoNote(null),
      backfillNote: deps.backfillNote?.() ?? null,
      chats: chats.map(({ leadId, syncError, lastAt, ...c }) => ({
        ...c,
        lastAt: lastAt.toISOString(),
        leadUrl: leadId ? deps.leadUrl(leadId) : null,
        zohoError: deps.zohoNote(c.id) ?? (syncError ? `Alan yazılamadı: ${syncError}` : null),
      })),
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
    const id = idOf(request.params);
    const ref = id ? await deps.store.chatRef(id) : null;
    const picture = ref ? await deps.waha.avatar(ref) : null;
    return picture ? reply.type(picture.type).send(picture.data) : reply.code(404).send();
  });

  app.get("/api/chats/:id/history", async (request, reply) => {
    const id = idOf(request.params);
    if (!id) return reply.code(404).send();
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
    const id = idOf(request.params);
    const ref = id ? await deps.store.chatRef(id) : null;
    if (!ref) return reply.code(404).send();
    return { phone: await deps.waha.phoneOf(ref).catch(() => null) };
  });

  app.get("/qr.png", async (_request, reply) => {
    const png = await deps.waha.qr();
    return png ? reply.type("image/png").send(png) : reply.code(404).send();
  });

  for (const [path, action] of [
    ["/api/connect", "connect"],
    ["/api/disconnect", "logout"],
  ] as const) {
    app.post(path, async () => {
      await deps.waha[action]();
      return {};
    });
  }

  app.post("/api/sending", async (request) => {
    deps.sender.setEnabled(json(request.body).enabled === true);
    return {};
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
      : file
        ? await deps.sender.sendFile(id, file)
        : "bad_file";
    if (result === "sent") await deps.auth.audit(userOf(request), "message.send_file", id!);
    return { result, message: SEND_RESULTS[result] };
  });

  app.post("/api/reply", async (request) => {
    const { chat, text } = json(request.body);
    const id = uuid(chat);
    const result: SendResult = id
      ? await deps.sender.send(id, typeof text === "string" ? text : "")
      : "no_target";
    if (result === "sent") await deps.auth.audit(userOf(request), "message.send", id!);
    return { result, message: SEND_RESULTS[result] };
  });

  return app;
}
