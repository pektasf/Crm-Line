import { createHash, timingSafeEqual } from "node:crypto";

import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";

import type { ActivityStore, Presence } from "./activity.js";
import { registerAuthRoutes, sessionToken } from "./auth-routes.js";
import type { User } from "./auth-store.js";
import type { Auth } from "./auth.js";
import { createChatAccess, type Access } from "./chat-access.js";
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
import type {
  ArchiveLineView,
  ArchivedLineView,
  OwnerPeriodView,
  SendingLimitsView,
  StateView,
} from "./api-types.js";
import { LIMITS, SEND_RESULTS, type Sender, type SendResult } from "./sender.js";
import { CHANNEL_ID, type ChatTarget, type SandboxStore } from "./store.js";
import { createThrottle } from "./throttle.js";
import type { TrialReason, TrialState } from "./trial-guard.js";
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
  /** Deneme hesabı kapısı (K31); "Şimdi yeniden dene" (K45). Zoho yoksa null. */
  trial?: { retryNow(): Promise<{ state: TrialState; reason: TrialReason | null }> } | null;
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
  /** Saat (sıklık sınırları için); testte verilir. */
  now?: () => number;
  /** SSE kalp atışı ve oturum yeniden denetimi aralığı (ms). */
  heartbeatMs?: number;
}

function samePassword(given: string, password: string): boolean {
  const hash = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(hash(given), hash(password));
}

/** Durum değiştiren yöntemler Origin denetimine tabidir. */
const WRITES = new Set(["POST", "PUT", "PATCH", "DELETE"]);
/**
 * Rota sınıfları (B7). Kayıtlı her yol tam olarak bir sınıfta olmalıdır; sınıfsız yol çalışma
 * zamanında rolden bağımsız 403 alır (fail-closed) ve testte düşer (`registeredRoutes`).
 * Sınıf yol bazlıdır (yöntemden bağımsız): aynı yolun GET/POST'u aynı sınıftadır; daha dar
 * kural (ör. `POST /api/tags` yalnız yönetici) işleyicinin kendi rol denetimindedir.
 */
/** Oturumsuz açık uçlar (arayüz dosyaları da açıktır). */
const PUBLIC = new Set(["/api/me", "/api/login", "/api/setup", ZOHO_PATHS.callback]);
/**
 * Yalnızca yönetici. ADR-021 (K43): sohbet içerik uçları (events, media, avatar, history, info,
 * reply, reply-file) bu kümeden çıkarıldı; her biri chat-access.ts kuralıyla sohbet bazında
 * denetlenir. Burada kalanlar yönetim uçlarıdır (rol denetimi, yolun varlığı sır değildir).
 */
const ADMIN = new Set([
  "/api/lines",
  "/api/lines/connect",
  "/api/lines/disconnect",
  "/api/lines/archive",
  "/api/lines/archived",
  "/api/lines/:id/qr",
  "/api/sending",
  "/api/sending/limits",
  "/api/users",
  ZOHO_PATHS.status,
  ZOHO_PATHS.connect,
  ZOHO_PATHS.disconnect,
  ZOHO_PATHS.trialCheck,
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
/**
 * Oturumlu her rol (danışman dahil). Her biri kendi denetimini yapar: sohbet uçları
 * chat-access.ts (ADR-021) ile sohbet bazında, kişisel uçlar (parola, çıkış, hazır yanıt)
 * kullanıcının kendisiyle, etiket tanımı/ortak hazır yanıt işleyicideki rol denetimiyle.
 */
const USER = new Set([
  "/api/logout",
  "/api/password",
  "/api/events",
  "/api/state",
  "/api/media/:id",
  "/api/chats/:id/avatar",
  "/api/chats/:id/history",
  "/api/chats/:id/info",
  "/api/chats/:id/read",
  "/api/chats/:id/notes",
  "/api/chats/:id/tags/:tagId",
  "/api/tags",
  "/api/tags/:id",
  "/api/canned",
  "/api/canned/:id",
  "/api/reply",
  "/api/reply-file",
]);

export type RouteClass = "public" | "ingest" | "asset" | "admin" | "user";

/** Arayüz dosyaları hariç sabit sınıf; null: sınıfsız (reddedilir). */
export function routeClass(path: string): RouteClass | null {
  if (path === INGEST_PATH) return "ingest";
  if (PUBLIC.has(path)) return "public";
  if (ADMIN.has(path)) return "admin";
  if (USER.has(path)) return "user";
  return null;
}

export interface RouteEntry {
  method: string;
  url: string;
  class: RouteClass | null;
}
const routeTables = new WeakMap<FastifyInstance, { routes: RouteEntry[] }>();
/** Uygulamaya kayıtlı tüm rotalar ve sınıfları (B7 testi). */
export const registeredRoutes = (app: FastifyInstance): RouteEntry[] =>
  routeTables.get(app)?.routes ?? [];

/**
 * B14: kullanıcı başına açık SSE bağlantısı üst sınırı; aşınca en eski kapanır. 6: panel sekme
 * başına iki akış açar (use-live-state, use-notes) ve tarayıcı HTTP/1.1'de köken başına zaten
 * 6 bağlantıyla sınırlıdır; daha düşük sınır 3 sekmede bağlantıları birbirine kapattırır.
 */
export const SSE_PER_USER = 6;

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

  const classOf = (path: string): RouteClass | null =>
    deps.assets.has(path) ? "asset" : routeClass(path);
  const routes: RouteEntry[] = [];
  routeTables.set(app, { routes });
  app.addHook("onRoute", (route) => {
    for (const method of [route.method].flat()) {
      routes.push({ method, url: route.url, class: classOf(route.url) });
    }
  });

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
    // Eşleşmeyen yolda url yoktur: oturum istenir, ardından 404 (önceki davranış).
    // Ingest'in yukarıdaki istisnası dışındaki çağrıları (ör. sorgu dizgili) oturum ister.
    const path = request.routeOptions.url;
    const cls = path ? classOf(path) : "user";
    if (cls === null) {
      // Sınıfsız rota (B7): rolden bağımsız varsayılan ret.
      deps.logError("yetki", "unclassified_route");
      return reply.code(403).send({ code: "forbidden" });
    }
    if (cls === "asset" || cls === "public") return;
    const user = await deps.auth.user(sessionToken(request));
    if (!user) return reply.code(401).send({ code: "login_required" });
    if (cls === "admin" && user.role !== "admin")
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
      access: (user, chatId) => reach(user, chatId),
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

  const now = deps.now ?? Date.now;
  const chatAccess = createChatAccess({
    chatLine: (chatId) => deps.store.chatLine(chatId),
    currentOwnerId: async (chatId) => (await deps.notes?.currentOwnerId(chatId)) ?? null,
  });
  const deniedThrottle = createThrottle(60_000, now);
  const openThrottle = createThrottle(10 * 60_000, now);
  // B4 / K44: yönetici içerik erişimi de loglanır (ADR-006, K15-4); (kullanıcı, sohbet) başına
  // dakikada bir. Telefon döndüren info ucu ayrı eylemle, aynı sıklıkla.
  const adminOpenThrottle = createThrottle(60_000, now);
  const infoThrottle = createThrottle(60_000, now);
  /**
   * Tek erişim noktası (ADR-021). Erişim yoksa target da null döner: çağıran 404 / no_target
   * verir, var/yok ayrımı yapmaz. Danışmanın var olan başka sohbete denemesi audit'e yazılır
   * (kullanıcı başına dakikada bir; yalnız sohbet kimliği, metin/telefon yok).
   */
  const reach = async (
    user: User,
    chatId: string | null,
  ): Promise<{ access: Access; target: ChatTarget | null }> => {
    if (!chatId) return { access: "none", target: null };
    const { access, target } = await chatAccess.resolve(user, chatId);
    if (access !== "none") return { access, target };
    if (target && deniedThrottle.allow(user.id)) {
      await deps.auth.audit(user, "access.denied", chatId);
    }
    return { access, target: null };
  };
  /** Sohbet satırı yalnız erişim varsa. */
  const chatOf = async (request: FastifyRequest, chatId: string | null) =>
    (await reach(userOf(request), chatId)).target;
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

  // Oturum denetimi onRequest'tedir. Gövdede veri yoktur (ADR-021: kimlik, hat, sayaç eklenmez);
  // içerik her yenilemede /api/state'in sohbet süzgecinden geçer. Kalp atışında oturum yeniden
  // denetlenir: askıya alınan veya süresi dolan kullanıcının bağlantısı kapanır.
  // B14: kullanıcı başına açık bağlantılar (ekleme sırası = yaş). Sınır aşılınca en eski kapanır.
  const streams = new Map<string, Set<() => void>>();
  app.get("/api/events", (request, reply) => {
    const token = sessionToken(request);
    const userId = userOf(request).id;
    reply.hijack();
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    reply.raw.write("retry: 3000\n\n");
    const off = deps.changes?.subscribe(() => reply.raw.write("data: change\n\n"));
    const own = streams.get(userId) ?? new Set<() => void>();
    streams.set(userId, own);
    const stop = () => {
      clearInterval(beat);
      off?.();
      own.delete(close);
      if (own.size === 0 && streams.get(userId) === own) streams.delete(userId);
    };
    const close = () => {
      stop();
      reply.raw.end();
    };
    const beat = setInterval(() => {
      void deps.auth.user(token).then((user) => {
        if (user) reply.raw.write(": canli\n\n");
        else close();
      }, close);
    }, deps.heartbeatMs ?? 25_000);
    request.raw.on("close", stop);
    own.add(close);
    while (own.size > SSE_PER_USER) {
      const oldest = own.values().next().value;
      oldest?.();
    }
  });

  // B13: okundu işareti durum değiştirir, GET'te değil burada (Origin denetimine tabi POST).
  // Okundu bilgisi sohbetin sahibinindir: yöneticinin izlemesi başkasının sayacını sıfırlamaz.
  app.post("/api/chats/:id/read", async (request, reply) => {
    const id = idOf(request.params);
    const user = userOf(request);
    const target = await chatOf(request, id);
    if (!target) return reply.code(404).send();
    if (user.role !== "admin" || !target.userId || target.userId === user.id) {
      await deps.store.markRead(id!);
    }
    return {};
  });

  app.get("/api/state", async (request): Promise<StateView> => {
    const { chat } = request.query as { chat?: unknown };
    const user = userOf(request);
    const admin = user.role === "admin";
    const requested = uuid(chat);
    // Sohbet seçimi erişim denetiminden geçer; erişimsiz seçim boş mesaj listesi verir.
    const target = await chatOf(request, requested);
    const selected = target ? requested : null;
    // İçerik okuması audit'e yazılır: danışman sohbet başına 10 dakikada bir (ADR-021),
    // yönetici dakikada bir (K44). Yalnız kimlik ve sohbet kimliği; metin/telefon yazılmaz.
    if (selected && (admin ? adminOpenThrottle : openThrottle).allow(`${user.id}:${selected}`)) {
      await deps.auth.audit(user, "chat.open", selected);
    }
    const [lines, chats, messages, tags, tagIds] = await Promise.all([
      linesFor(user),
      // Danışmanda sorgu sahip/hat süzgecini uygular (store.listChats).
      deps.store.listChats(admin ? undefined : user.id),
      selected ? deps.store.listMessages(selected) : [],
      deps.notes?.listTags() ?? [],
      deps.notes?.tagIdsByChat() ?? new Map<string, string[]>(),
    ]);
    return {
      lines,
      sending: deps.sender.enabled(),
      killed: deps.kill?.active() ?? false,
      // Genel Zoho, dolgu ve ilk aktarım durumu yöneticiye özeldir (ADR-021 madde 6).
      zohoNote: admin ? deps.zohoNote(null) : null,
      backfillNote: admin ? (deps.backfillNote?.() ?? null) : null,
      firstTransfer: admin ? (deps.firstTransfer?.() ?? null) : null,
      chats: chats.map(({ leadId, syncError, lastAt, waitingSince, ...c }) => ({
        ...c,
        tagIds: tagIds.get(c.id) ?? [],
        lastAt: lastAt.toISOString(),
        waitingSince: waitingSince?.toISOString() ?? null,
        leadUrl: leadId ? deps.leadUrl(leadId) : null,
        // Ham Zoho hata metni yalnız yöneticiye gider.
        zohoError: admin
          ? (deps.zohoNote(c.id) ?? (syncError ? `Alan yazılamadı: ${syncError}` : null))
          : deps.zohoNote(c.id) || syncError
            ? "Zoho'ya yazılamadı veya bekliyor; yöneticiye bildirin."
            : null,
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
    // Medya -> mesaj -> sohbet zinciri: erişim, içerik okunmadan önce denetlenir. Sohbet
    // kimliği yoksa danışman için kapalı kalır.
    if (found && userOf(request).role !== "admin") {
      if (!found.chatId || !(await chatOf(request, found.chatId))) return reply.code(404).send();
    }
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
    const target = await chatOf(request, idOf(request.params));
    const picture = target ? await deps.waha(target.session).avatar(target.ref) : null;
    return picture ? reply.type(picture.type).send(picture.data) : reply.code(404).send();
  });

  app.get("/api/chats/:id/history", async (request, reply) => {
    const id = idOf(request.params);
    if (!id || !(await chatOf(request, id))) return reply.code(404).send();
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
    const target = await chatOf(request, id);
    if (!target) return reply.code(404).send();
    // B4: telefon numarası erişimi audit'e yazılır (numara yazılmaz), dakikada bir.
    const user = userOf(request);
    if (infoThrottle.allow(`${user.id}:${id}`)) await deps.auth.audit(user, "chat.info", id!);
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
      await deps.auth.audit(userOf(request), record, undefined, line.id);
      return {};
    });
  }

  // K45: deneme hesabı kapısını beklemeden yeniden dener. Sunucu genelinde 30 sn'de bir
  // (Zoho'ya tek okuma isteği). Kapatma anahtarı açıkken Zoho okunmaz. Yanıtta ve audit'te
  // yalnız durum kodu; kimlik değeri ve Zoho yanıtı yok.
  const trialThrottle = createThrottle(30_000, now);
  app.post(ZOHO_PATHS.trialCheck, async (request, reply) => {
    if (!deps.trial || !deps.zoho?.isConnected()) {
      return reply.code(409).send({ code: "not_connected" });
    }
    if (deps.kill?.active()) return reply.code(409).send({ code: "killed" });
    if (!trialThrottle.allow("trial")) return reply.code(429).send({ code: "too_soon" });
    const result = await deps.trial.retryNow();
    await deps.auth.audit(userOf(request), "zoho.trial_check");
    deps.changes?.notify();
    return result;
  });

  // Hat kaldırma (K45): satır ve geçmiş silinmez (AGENTS kural 2), hat arşivlenir. Önce WhatsApp
  // oturumu kapatılır (çıkış + durdurma); kapatılamasa da hat kaldırılır ve yanıt bunu bildirir
  // (telefondaki "Bağlı cihazlar"dan elle kaldırılır). Ana hat kaldırılamaz (kurulum hattı).
  app.post("/api/lines/archive", async (request, reply): Promise<ArchiveLineView | undefined> => {
    const line = await lineById(json(request.body).id);
    if (!line) return reply.code(404).send({ code: "not_found" });
    if (line.id === CHANNEL_ID) return reply.code(409).send({ code: "main_line" });
    const waha = deps.waha(line.session);
    let sessionClosed = true;
    if ((await waha.status()) !== "NONE") {
      try {
        await waha.logout();
      } catch (error) {
        sessionClosed = false;
        deps.logError("hat_kaldir", errorCode(error));
      }
    }
    const archived = await deps.store.archiveLine(line.id);
    if (!archived) return reply.code(404).send({ code: "not_found" });
    // Yalnız hat kimliği; ad, numara ve metin yazılmaz.
    await deps.auth.audit(userOf(request), "line.archive", undefined, line.id);
    deps.changes?.notify();
    return { chats: archived.chats, sessionClosed };
  });

  app.get("/api/lines/archived", async (): Promise<ArchivedLineView[]> =>
    (await deps.store.archivedLines()).map(({ archivedAt, ...l }) => ({
      ...l,
      archivedAt: archivedAt.toISOString(),
    })),
  );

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
      : !(await chatOf(request, id))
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
    const result: SendResult = (await chatOf(request, id))
      ? await deps.sender.send(id!, typeof text === "string" ? text : "")
      : "no_target";
    if (result === "sent") await deps.auth.audit(userOf(request), "message.send", id!);
    return { result, message: SEND_RESULTS[result] };
  });

  return app;
}
