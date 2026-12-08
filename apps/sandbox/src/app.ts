import { createHash, timingSafeEqual } from "node:crypto";

import Fastify, { type FastifyInstance } from "fastify";

import { isValidWahaSignature } from "./crypto.js";
import { PANEL_SCRIPT, renderPage } from "./page.js";
import { SEND_RESULTS, type Sender, type SendResult } from "./sender.js";
import type { SandboxStore } from "./store.js";
import type { WahaClient } from "./waha-client.js";
import { InvalidEventError, parseWahaEvent } from "./waha-event.js";

export const INGEST_PATH = "/ingest/waha";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface SandboxDeps {
  hmacKey: string;
  panelPassword: string;
  port: number;
  store: SandboxStore;
  waha: WahaClient;
  sender: Sender;
  /** chatId null: Zoho'nun genel durumu; aksi hâlde sohbetin bekleme nedeni. */
  zohoNote: (chatId: string | null) => string | null;
  leadUrl: (leadId: string) => string | null;
  /** Yalnızca hata adı/kodu alır; mesaj metni, kimlik veya yük verilmez. */
  logError: (context: string, code: string) => void;
}

/** HTTP Basic; kullanıcı adı önemsiz. Diğer kaplar host.docker.internal ile panele ulaşabilir. */
function hasPassword(header: unknown, password: string): boolean {
  if (typeof header !== "string" || !header.startsWith("Basic ")) return false;
  const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
  const given = decoded.slice(decoded.indexOf(":") + 1);
  const hash = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(hash(given), hash(password));
}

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

  app.addHook("onRequest", async (request, reply) => {
    reply.headers({
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        "default-src 'none'; script-src 'self'; connect-src 'self'; img-src 'self'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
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
    if (!hasPassword(request.headers.authorization, deps.panelPassword)) {
      return reply.header("WWW-Authenticate", 'Basic realm="izgi-sandbox"').code(401).send();
    }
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
    try {
      parsed = parseWahaEvent(JSON.parse(raw.toString("utf8")));
    } catch (error) {
      if (!(error instanceof InvalidEventError || error instanceof SyntaxError)) throw error;
      deps.logError("ingest", "invalid_event");
      return reply.code(400).send({ code: "invalid_event" });
    }
    // Ham yük saklanmaz (düz metin içerir). Kayıt hatasında 500 döner, WAHA yeniden dener.
    if (parsed.kind === "ignored") return reply.code(200).send({ result: "ignored" });
    const isNew = await deps.store.save(parsed.message);
    return reply.code(200).send({ result: isNew ? "saved" : "duplicate" });
  });

  const uuid = (v: unknown) => (typeof v === "string" && UUID.test(v) ? v : null);
  const back = (chat: string | null, result?: SendResult) =>
    `/?${new URLSearchParams({ ...(chat ? { chat } : {}), ...(result ? { r: result } : {}) })}`;
  const form = (body: unknown) =>
    new URLSearchParams(Buffer.isBuffer(body) ? body.toString("utf8") : "");

  app.get("/", async (request, reply) => {
    const { chat, q, r } = request.query as { chat?: unknown; q?: unknown; r?: unknown };
    const selected = uuid(chat);
    if (selected) await deps.store.markRead(selected);
    const [status, chats, messages] = await Promise.all([
      deps.waha.status(),
      deps.store.listChats(),
      selected ? deps.store.listMessages(selected) : [],
    ]);
    // Sorgu dizesinden yalnızca bilinen sonuç kodu alınır; serbest metin gösterilmez.
    const flash =
      typeof r === "string" && Object.hasOwn(SEND_RESULTS, r)
        ? SEND_RESULTS[r as SendResult]
        : null;
    return reply.type("text/html; charset=utf-8").send(
      renderPage({
        status,
        chats: chats.map((c) => ({ ...c, note: deps.zohoNote(c.id) })),
        selected,
        messages,
        query: typeof q === "string" ? q.slice(0, 100) : "",
        zohoNote: deps.zohoNote(null),
        leadUrl: deps.leadUrl,
        sending: deps.sender.enabled(),
        flash,
      }),
    );
  });

  app.get("/panel.js", async (_request, reply) =>
    reply.type("text/javascript; charset=utf-8").send(PANEL_SCRIPT),
  );

  app.post("/sending", async (request, reply) => {
    const fields = form(request.body);
    deps.sender.setEnabled(fields.get("enabled") === "1");
    return reply.redirect(back(uuid(fields.get("chat"))), 303);
  });

  app.post("/reply", async (request, reply) => {
    const fields = form(request.body);
    const chat = uuid(fields.get("chat"));
    const result = chat ? await deps.sender.send(chat, fields.get("text") ?? "") : "no_target";
    return reply.redirect(back(chat, result), 303);
  });

  app.get("/qr.png", async (_request, reply) => {
    const png = await deps.waha.qr();
    return png ? reply.type("image/png").send(png) : reply.code(404).send();
  });

  for (const [path, action] of [
    ["/connect", "connect"],
    ["/disconnect", "logout"],
  ] as const) {
    app.post(path, async (_request, reply) => {
      await deps.waha[action]();
      return reply.redirect("/", 303);
    });
  }

  return app;
}
